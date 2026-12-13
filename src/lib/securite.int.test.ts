import bcrypt from "bcryptjs";
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createProduct, orderBody, setShopSettings } from "../../tests/factories";
import { formRequest, jsonRequest, readJson, request } from "../../tests/helpers";
import { POST as adminLogin } from "@/app/api/auth/login/route";
import { POST as customerLogin } from "@/app/api/customer/login/route";
import { POST as register } from "@/app/api/customer/register/route";
import { POST as placeOrder } from "@/app/api/storefront/orders/route";
import { POST as upload } from "@/app/api/upload/route";
import { POST as adminLogout } from "@/app/api/auth/logout/route";
import { POST as customerLogout } from "@/app/api/customer/logout/route";
import { PUT as changePassword } from "@/app/api/customer/password/route";
import { GET as customerMe } from "@/app/api/customer/me/route";
import { verifyAuth } from "@/lib/auth";
import { signCustomerToken } from "@/lib/customer-auth";
import { SignJWT } from "jose";
import { jwtKey } from "@/lib/jwt-secret";

async function admin() {
  return prisma.user.create({
    data: { email: "chef@test.local", password: await bcrypt.hash("Bon-mot-de-passe1", 4), nom: "C", prenom: "C", role: "ADMIN" },
  });
}

describe("sécurité des connexions", () => {
  it("cookie de session admin illisible par JavaScript, jeton absent de la réponse", async () => {
    await admin();
    const res = await adminLogin(jsonRequest("/api/auth/login", { email: "chef@test.local", password: "Bon-mot-de-passe1" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toMatch(/auth_token=.*HttpOnly/i);
    const body = await readJson<Record<string, unknown> & { user: Record<string, unknown> }>(res);
    expect(body.token).toBeUndefined();
    expect(body.user.token).toBeUndefined();
  });

  it("admin : après 5 mauvais mots de passe depuis cet appareil, même le bon y est refusé 15 minutes", async () => {
    await admin();
    for (let i = 0; i < 5; i++) {
      const res = await adminLogin(jsonRequest("/api/auth/login", { email: "chef@test.local", password: `faux${i}` }));
      expect(res.status).toBe(401);
    }
    const blocked = await adminLogin(jsonRequest("/api/auth/login", { email: "CHEF@test.local", password: "Bon-mot-de-passe1" }));
    expect(blocked.status).toBe(429);
  });

  it("admin : une connexion réussie remet le compteur du compte à zéro", async () => {
    await admin();
    for (let i = 0; i < 4; i++) await adminLogin(jsonRequest("/api/auth/login", { email: "chef@test.local", password: "faux" }));
    expect((await adminLogin(jsonRequest("/api/auth/login", { email: "chef@test.local", password: "Bon-mot-de-passe1" }))).status).toBe(200);
    for (let i = 0; i < 4; i++) {
      expect((await adminLogin(jsonRequest("/api/auth/login", { email: "chef@test.local", password: "faux" }))).status).toBe(401);
    }
  });

  it("admin : un inconnu ne peut pas bloquer la propriétaire du compte depuis un autre appareil", async () => {
    await admin();
    const attacker = { "x-forwarded-for": "102.164.1.1" };
    for (let i = 0; i < 8; i++) await adminLogin(jsonRequest("/api/auth/login", { email: "chef@test.local", password: "faux" }, "POST", attacker));
    expect((await adminLogin(jsonRequest("/api/auth/login", { email: "chef@test.local", password: "Bon-mot-de-passe1" }, "POST", attacker))).status).toBe(429);
    const owner = { "x-forwarded-for": "41.82.9.9" };
    expect((await adminLogin(jsonRequest("/api/auth/login", { email: "chef@test.local", password: "Bon-mot-de-passe1" }, "POST", owner))).status).toBe(200);
  });

  it("admin : une IP qui essaie beaucoup de comptes est arrêtée après 20 essais", async () => {
    const ip = { "x-forwarded-for": "102.164.2.2" };
    for (let i = 0; i < 20; i++) {
      expect((await adminLogin(jsonRequest("/api/auth/login", { email: `x${i}@test.local`, password: "faux" }, "POST", ip))).status).toBe(401);
    }
    expect((await adminLogin(jsonRequest("/api/auth/login", { email: "y@test.local", password: "faux" }, "POST", ip))).status).toBe(429);
  });

  it("client : force brute bloquée, cookie httpOnly", async () => {
    await prisma.customer.create({
      data: { email: "awa@test.local", password: await bcrypt.hash("Secret-123", 4), nom: "D", prenom: "A", telephone: "771234567" },
    });
    const ok = await customerLogin(jsonRequest("/api/customer/login", { email: "awa@test.local", password: "Secret-123" }));
    expect(ok.headers.get("set-cookie")).toMatch(/customer_token=.*HttpOnly/i);
    expect((await readJson<Record<string, unknown>>(ok)).token).toBeUndefined();
    for (let i = 0; i < 10; i++) await customerLogin(jsonRequest("/api/customer/login", { email: "awa@test.local", password: "faux" }));
    expect((await customerLogin(jsonRequest("/api/customer/login", { email: "awa@test.local", password: "Secret-123" }))).status).toBe(429);
  });

  it("inscription : mot de passe de 8 caractères minimum", async () => {
    const base = { nom: "D", prenom: "A", telephone: "771234567", email: "n@test.local" };
    expect((await register(jsonRequest("/api/customer/register", { ...base, password: "1234567" }))).status).toBe(400);
    expect((await register(jsonRequest("/api/customer/register", { ...base, password: "12345678" }))).status).toBe(201);
  });
});

describe("abus", () => {
  it("Orange : 60 clientes derrière la même IP commandent sans être bloquées", async () => {
    await setShopSettings();
    const product = await createProduct({ stock: 1000 });
    const orange = { "x-forwarded-for": "41.82.1.1" };
    for (let i = 0; i < 60; i++) {
      const phone = `77${String(1000000 + i)}`;
      const res = await placeOrder(
        jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { telephone: phone }), "POST", orange),
      );
      expect(res.status).toBe(201);
    }
  });

  it("même numéro de téléphone : refusé au-delà de 6 commandes par heure, quel que soit le format", async () => {
    await setShopSettings();
    const product = await createProduct({ stock: 1000 });
    const formats = ["771234567", "77 123 45 67", "+221 77 123 45 67", "00221771234567"];
    for (let i = 0; i < 6; i++) {
      const telephone = formats[i % formats.length];
      const res = await placeOrder(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { telephone })));
      expect(res.status).toBe(201);
    }
    const blocked = await placeOrder(jsonRequest("/api/storefront/orders", orderBody([{ productId: product.id }], { telephone: "771234567" })));
    expect(blocked.status).toBe(429);
  });

  it("connexion : une cliente bloquée ne bloque pas les autres de la même IP", async () => {
    for (const email of ["a@test.local", "b@test.local"]) {
      await prisma.customer.create({
        data: { email, password: await bcrypt.hash("Secret-123", 4), nom: "D", prenom: "A", telephone: "771234567" },
      });
    }
    const orange = { "x-forwarded-for": "41.82.1.1" };
    for (let i = 0; i < 11; i++) await customerLogin(jsonRequest("/api/customer/login", { email: "a@test.local", password: "faux" }, "POST", orange));
    expect((await customerLogin(jsonRequest("/api/customer/login", { email: "a@test.local", password: "Secret-123" }, "POST", orange))).status).toBe(429);
    const other = await customerLogin(jsonRequest("/api/customer/login", { email: "b@test.local", password: "Secret-123" }, "POST", orange));
    expect(other.status).toBe(200);
  });

  it("envoi de photo refusé sans session admin, même si le proxy était contourné", async () => {
    const form = new FormData();
    form.append("file", new File([new Uint8Array([1, 2, 3])], "x.png", { type: "image/png" }));
    expect((await upload(formRequest("/api/upload", form))).status).toBe(401);
  });
});

/** Valeur du cookie posé par une réponse de connexion. */
function cookieFrom(res: Response, name: string) {
  return res.headers.get("set-cookie")?.match(new RegExp(`${name}=([^;]+)`))?.[1] ?? "";
}

describe("sessions annulables (comme jamal_nadir)", () => {
  it("admin : après la déconnexion, le jeton copié ne vaut plus rien", async () => {
    await admin();
    const res = await adminLogin(jsonRequest("/api/auth/login", { email: "chef@test.local", password: "Bon-mot-de-passe1" }));
    const token = cookieFrom(res, "auth_token");
    const withToken = () => request("/api/orders", { headers: { cookie: `auth_token=${token}` } });
    expect(await verifyAuth(withToken())).not.toBeNull();
    await adminLogout(withToken());
    expect(await verifyAuth(withToken())).toBeNull();
  });

  it("admin : un ancien jeton sans session (signé avant ce changement) est refusé", async () => {
    const old = await new SignJWT({ userId: 1, email: "a@test.local", role: "ADMIN", nom: "A", prenom: "A" })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("7d")
      .sign(jwtKey());
    expect(await verifyAuth(request("/api/orders", { headers: { cookie: `auth_token=${old}` } }))).toBeNull();
  });

  it("client : déconnexion, puis changement de mot de passe qui ferme les autres appareils", async () => {
    const c = await prisma.customer.create({
      data: { email: "awa@test.local", password: await bcrypt.hash("Secret-123", 4), nom: "D", prenom: "A", telephone: "771234567" },
    });
    const payload = { customerId: c.id, email: c.email, nom: c.nom, prenom: c.prenom };
    const phone = await signCustomerToken(payload);
    const laptop = await signCustomerToken(payload);
    const me = (token: string) => customerMe(request("/api/customer/me", { headers: { cookie: `customer_token=${token}` } }));
    expect((await me(phone)).status).toBe(200);

    // Changement de mot de passe depuis le téléphone : l'ordinateur est déconnecté, pas le téléphone.
    const change = await changePassword(
      jsonRequest("/api/customer/password", { currentPassword: "Secret-123", newPassword: "Nouveau-456" }, "PUT", { cookie: `customer_token=${phone}` }),
    );
    expect(change.status).toBe(200);
    expect((await me(laptop)).status).toBe(401);
    expect((await me(phone)).status).toBe(200);

    await customerLogout(request("/api/customer/logout", { method: "POST", headers: { cookie: `customer_token=${phone}` } }));
    expect((await me(phone)).status).toBe(401);
  });
});

describe("connexion : on ne devine pas quels e-mails existent", () => {
  it("un e-mail inconnu prend autant de temps qu'un mauvais mot de passe", async () => {
    await prisma.user.create({
      data: { email: "chef@test.local", password: await bcrypt.hash("Bon-mot-de-passe1", 10), nom: "C", prenom: "C", role: "ADMIN" },
    });
    const time = async (email: string, ip: string) => {
      const start = performance.now();
      const res = await adminLogin(jsonRequest("/api/auth/login", { email, password: "faux" }, "POST", { "x-forwarded-for": ip }));
      expect(res.status).toBe(401);
      return performance.now() - start;
    };
    await time("inconnu@test.local", "1.1.1.0"); // prépare le hash bidon
    const known = await time("chef@test.local", "1.1.1.1");
    const unknown = await time("inconnu2@test.local", "1.1.1.2");
    // Même coût bcrypt des deux côtés : l'inconnu ne répond pas en quelques millisecondes.
    expect(unknown).toBeGreaterThan(known * 0.4);
  });
});
