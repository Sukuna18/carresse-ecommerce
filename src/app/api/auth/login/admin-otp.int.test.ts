import bcrypt from "bcryptjs";
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { jsonRequest, readJson, testState } from "../../../../../tests/helpers";
import { POST as login } from "./route";
import { POST as verify } from "./verify/route";

type LoginBody = { otp?: boolean; challenge?: string; sentTo?: string; user?: { email: string }; message?: string };

async function admin(email = "chef@test.local") {
  return prisma.user.create({
    data: { email, password: await bcrypt.hash("Bon-mot-de-passe1", 4), nom: "C", prenom: "C", role: "ADMIN" },
  });
}

const signIn = (headers: Record<string, string> = {}, email = "chef@test.local") =>
  login(jsonRequest("/api/auth/login", { email, password: "Bon-mot-de-passe1" }, "POST", headers));

/** Le code envoyé dans le dernier e-mail. */
function lastCode() {
  return testState.emails.at(-1)?.subject.match(/^(\d{6})/)?.[1] ?? "";
}

function cookieFrom(res: Response, name: string) {
  return res.headers.get("set-cookie")?.match(new RegExp(`${name}=([^;]+)`))?.[1];
}

describe("connexion admin en deux étapes (comme jamal_nadir)", () => {
  it("sans envoi d'e-mails configuré : le mot de passe suffit", async () => {
    await admin();
    const res = await signIn();
    expect(res.status).toBe(200);
    expect(cookieFrom(res, "auth_token")).toBeTruthy();
    expect(testState.emails).toHaveLength(0);
  });

  it("le mot de passe seul n'ouvre pas la session : un code part par e-mail, puis le code l'ouvre", async () => {
    testState.emailConfigured = true;
    await admin();
    const first = await signIn();
    const body = await readJson<LoginBody>(first);
    expect(body.otp).toBe(true);
    expect(body.sentTo).toBe("c•••@test.local");
    expect(cookieFrom(first, "auth_token")).toBeUndefined();
    expect(testState.emails.at(-1)?.to).toBe("chef@test.local");

    const ok = await verify(jsonRequest("/api/auth/login/verify", { challenge: body.challenge, code: lastCode(), remember: false }));
    expect(ok.status).toBe(200);
    expect(cookieFrom(ok, "auth_token")).toBeTruthy();
    expect(cookieFrom(ok, "admin_device")).toBeUndefined();
    // Un code ne sert qu'une fois.
    const again = await verify(jsonRequest("/api/auth/login/verify", { challenge: body.challenge, code: lastCode(), remember: false }));
    expect(again.status).toBe(400);
  });

  it("5 mauvais codes : il faut se reconnecter pour en recevoir un nouveau", async () => {
    testState.emailConfigured = true;
    await admin();
    const { challenge } = await readJson<LoginBody>(await signIn());
    const good = lastCode();
    const wrong = good === "000000" ? "111111" : "000000";
    for (let i = 1; i <= 4; i++) {
      const res = await readJson<LoginBody>(await verify(jsonRequest("/api/auth/login/verify", { challenge, code: wrong })));
      expect(res.message).toContain(`${5 - i} essai`);
    }
    const fifth = await readJson<LoginBody>(await verify(jsonRequest("/api/auth/login/verify", { challenge, code: wrong })));
    expect(fifth.message).toContain("Trop d'essais");
    expect((await verify(jsonRequest("/api/auth/login/verify", { challenge, code: good }))).status).toBe(400);
  });

  it("code expiré refusé", async () => {
    testState.emailConfigured = true;
    await admin();
    const { challenge } = await readJson<LoginBody>(await signIn());
    await prisma.adminOtp.update({ where: { id: challenge! }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const res = await readJson<LoginBody>(await verify(jsonRequest("/api/auth/login/verify", { challenge, code: lastCode() })));
    expect(res.message).toContain("expiré");
  });

  it("« Se souvenir de cet appareil » : plus de code sur cet appareil pendant 30 jours", async () => {
    testState.emailConfigured = true;
    await admin();
    const { challenge } = await readJson<LoginBody>(await signIn());
    const ok = await verify(jsonRequest("/api/auth/login/verify", { challenge, code: lastCode(), remember: true }));
    const device = cookieFrom(ok, "admin_device");
    expect(device).toBeTruthy();
    expect(ok.headers.get("set-cookie")).toMatch(/admin_device=.*HttpOnly/i);

    const sent = testState.emails.length;
    const direct = await signIn({ cookie: `admin_device=${device}` });
    expect(cookieFrom(direct, "auth_token")).toBeTruthy();
    expect(testState.emails).toHaveLength(sent);

    // Ailleurs (sans le cookie), le code est toujours demandé.
    expect((await readJson<LoginBody>(await signIn())).otp).toBe(true);
  });

  it("cookie d'appareil falsifié ou d'un autre admin : le code est demandé", async () => {
    testState.emailConfigured = true;
    const a = await admin();
    await admin("autre@test.local");
    const { challenge } = await readJson<LoginBody>(await signIn());
    const ok = await verify(jsonRequest("/api/auth/login/verify", { challenge, code: lastCode(), remember: true }));
    const device = cookieFrom(ok, "admin_device")!;

    const forged = device.replace(/^\d+\./, `${a.id}.`).replace(/\.(\d+)\./, `.${Date.now() + 999 * 86400_000}.`);
    expect((await readJson<LoginBody>(await signIn({ cookie: `admin_device=${forged}` }))).otp).toBe(true);
    const other = await signIn({ cookie: `admin_device=${device}` }, "autre@test.local");
    expect((await readJson<LoginBody>(other)).otp).toBe(true);
  });

  it("mauvais mot de passe : aucun code n'est envoyé", async () => {
    testState.emailConfigured = true;
    await admin();
    const res = await login(jsonRequest("/api/auth/login", { email: "chef@test.local", password: "faux" }));
    expect(res.status).toBe(401);
    expect(testState.emails).toHaveLength(0);
  });
});
