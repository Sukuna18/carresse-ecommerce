import bcrypt from "bcryptjs";
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { flushAfter, jsonRequest, readJson, testState } from "../../../../../../tests/helpers";
import { POST as forgot } from "./route";
import { POST as reset } from "../reset/route";
import { POST as login } from "@/app/api/customer/login/route";
import { createSession, sessionActive } from "@/lib/sessions";

async function customer() {
  return prisma.customer.create({
    data: { email: "awa@test.local", password: await bcrypt.hash("Ancien-mdp-1", 4), nom: "Diop", prenom: "Awa", telephone: "+221771234567" },
  });
}
const ask = (email: string) => forgot(jsonRequest("/api/customer/password/forgot", { email }));
const choose = (token: string, newPassword: string) => reset(jsonRequest("/api/customer/password/reset", { token, newPassword }));
/** Le jeton du lien envoyé dans le dernier e-mail. */
const tokenFromEmail = () => /token=([\w-]+)/.exec(testState.emails.at(-1)?.text ?? "")?.[1] ?? "";

describe("client : mot de passe oublié", () => {
  it("même réponse que le compte existe ou non ; e-mail seulement au compte existant", async () => {
    testState.emailConfigured = true;
    await customer();
    const known = await ask("Awa@Test.local");
    const unknown = await ask("personne@test.local");
    await flushAfter();
    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(await readJson(known)).toEqual(await readJson(unknown));
    expect(testState.emails).toHaveLength(1);
    expect(testState.emails[0].to).toBe("awa@test.local");
    expect(testState.emails[0].text).toContain("/compte/nouveau-mot-de-passe?token=");
    // Le jeton n'est pas gardé en clair.
    const stored = await prisma.passwordReset.findFirstOrThrow();
    expect(stored.tokenHash).not.toBe(tokenFromEmail());
  });

  it("le lien change le mot de passe une seule fois et ferme toutes les sessions", async () => {
    testState.emailConfigured = true;
    const c = await customer();
    const sid = await createSession("client", c.id, 30);
    await ask("awa@test.local");
    await flushAfter();
    const token = tokenFromEmail();

    expect((await choose(token, "court")).status).toBe(400);
    expect((await choose(token, "Nouveau-mdp-1")).status).toBe(200);
    expect(await sessionActive("client", sid, c.id)).toBe(false);
    const ok = await login(jsonRequest("/api/customer/login", { email: "awa@test.local", password: "Nouveau-mdp-1" }));
    expect(ok.status).toBe(200);

    const again = await choose(token, "Encore-autre-1");
    expect(again.status).toBe(400);
    expect((await readJson(again)).message).toMatch(/expiré ou a déjà servi/);
  });

  it("lien expiré, faux jeton, ou ancien lien après une nouvelle demande : refusés", async () => {
    testState.emailConfigured = true;
    await customer();
    await ask("awa@test.local");
    await flushAfter();
    const first = tokenFromEmail();
    await ask("awa@test.local");
    await flushAfter();
    expect((await choose(first, "Nouveau-mdp-1")).status).toBe(400);
    expect((await choose("faux-jeton", "Nouveau-mdp-1")).status).toBe(400);

    await prisma.passwordReset.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await choose(tokenFromEmail(), "Nouveau-mdp-1")).status).toBe(400);
  });

  it("pas plus de 3 liens par heure pour une même adresse", async () => {
    testState.emailConfigured = true;
    await customer();
    for (let i = 0; i < 3; i++) expect((await ask("awa@test.local")).status).toBe(200);
    expect((await ask("awa@test.local")).status).toBe(429);
    // Une autre cliente, derrière la même IP (Orange), n'est pas bloquée.
    expect((await ask("fatou@test.local")).status).toBe(200);
  });
});
