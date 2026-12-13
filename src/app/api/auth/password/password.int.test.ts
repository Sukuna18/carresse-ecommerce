import bcrypt from "bcryptjs";
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { jsonRequest, loginAsAdmin, readJson, testState } from "../../../../../tests/helpers";
import { POST as changePassword } from "./route";
import { signToken, verifyToken } from "@/lib/auth";

async function admin() {
  return prisma.user.create({
    data: { email: "chef@test.local", password: await bcrypt.hash("Ancien-mdp-1", 4), nom: "C", prenom: "C", role: "ADMIN" },
  });
}
const put = (body: unknown) => changePassword(jsonRequest("/api/auth/password", body));

describe("admin : changer son mot de passe", () => {
  it("sans session : refusé", async () => {
    await admin();
    expect((await put({ currentPassword: "Ancien-mdp-1", newPassword: "Nouveau-mot-de-passe" })).status).toBe(401);
  });

  it("mauvais mot de passe actuel ou nouveau de moins de 12 caractères : refusé, rien ne change", async () => {
    const u = await admin();
    await loginAsAdmin(u.id);
    const wrong = await put({ currentPassword: "faux", newPassword: "Nouveau-mot-de-passe" });
    expect(wrong.status).toBe(400); // pas 401 : l'admin se déconnecterait
    expect((await readJson(wrong)).message).toBe("Mot de passe actuel incorrect.");
    expect((await put({ currentPassword: "Ancien-mdp-1", newPassword: "Onze-caract" })).status).toBe(400);
    const after = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(await bcrypt.compare("Ancien-mdp-1", after.password)).toBe(true);
  });

  it("bon mot de passe : enregistré, cet appareil reste connecté, les autres sont déconnectés", async () => {
    const u = await admin();
    const other = await signToken({ userId: u.id, email: u.email, role: "ADMIN", nom: "C", prenom: "C" });
    await loginAsAdmin(u.id);
    const current = testState.cookies.get("auth_token")!;
    const res = await put({ currentPassword: "Ancien-mdp-1", newPassword: "Nouveau-mot-de-passe" });
    expect(res.status).toBe(200);
    const after = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(await bcrypt.compare("Nouveau-mot-de-passe", after.password)).toBe(true);
    expect(await verifyToken(current)).not.toBeNull();
    expect(await verifyToken(other)).toBeNull();
  });
});
