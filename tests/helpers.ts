/**
 * Outils des tests d'intégration (routes API sur la base jetable).
 *
 *   const product = await createProduct({ price: 8000, weight: 0.5 });
 *   const res = await POST(jsonRequest("/api/storefront/orders", orderBody(product.id)));
 *   expect(res.status).toBe(201);
 *   await flushAfter();                 // travail lancé avec after() (alertes, e-mails)
 */
import { NextRequest } from "next/server";

/** Ce que voient et notent les services simulés pendant un test. */
export const testState = {
  cookies: new Map<string, string>(),
  afterTasks: [] as Promise<unknown>[],
  uploads: [] as { pathname: string; url: string; body: unknown }[],
  emails: [] as { to: string; subject: string; html?: string; text?: string }[],
  pushes: [] as { count: number; payload: unknown }[],
  /** true pour tester les cas « e-mail configuré ». */
  emailConfigured: false,
};

export function resetTestState() {
  testState.cookies.clear();
  testState.afterTasks = [];
  testState.uploads = [];
  testState.emails = [];
  testState.pushes = [];
  testState.emailConfigured = false;
}

/** Attend tout ce que la route a lancé avec after(). */
export async function flushAfter() {
  while (testState.afterTasks.length) {
    await Promise.allSettled(testState.afterTasks.splice(0));
  }
}

const BASE = "https://test.local";

/** Une requête telle que la reçoit la route (avec les cookies du test). */
export function request(path: string, init: { method?: string; headers?: Record<string, string>; body?: BodyInit } = {}) {
  const headers = new Headers(init.headers);
  const cookie = [...testState.cookies].map(([name, value]) => `${name}=${value}`).join("; ");
  if (cookie && !headers.has("cookie")) headers.set("cookie", cookie);
  return new NextRequest(new URL(path, BASE), { method: init.method ?? "GET", headers, body: init.body });
}

export function jsonRequest(path: string, body: unknown, method = "POST", headers: Record<string, string> = {}) {
  return request(path, { method, headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
}

export function formRequest(path: string, form: FormData, method = "POST") {
  return request(path, { method, body: form });
}

/** Second argument des routes dynamiques : `{ params: Promise<{ id }> }`. */
export function params<T extends Record<string, string>>(value: T) {
  return { params: Promise.resolve(value) };
}

export async function readJson<T = Record<string, unknown>>(response: Response) {
  return (await response.json()) as T;
}

/** Connecte un compte admin (cookie auth_token signé, comme après /api/auth/login). */
export async function loginAsAdmin(userId = 1) {
  const { signToken } = await import("@/lib/auth");
  testState.cookies.set("auth_token", await signToken({ userId, email: "admin@test.local", role: "ADMIN", nom: "Admin", prenom: "Test" }));
}

/** Connecte un client (cookie customer_token signé). */
export async function loginAsCustomer(customerId: number, email = "client@test.local") {
  const { signCustomerToken } = await import("@/lib/customer-auth");
  const token = await (signCustomerToken as (p: Record<string, unknown>) => Promise<string>)({ customerId, email, prenom: "Client", nom: "Test" });
  testState.cookies.set("customer_token", token);
}
