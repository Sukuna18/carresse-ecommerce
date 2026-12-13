import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllEnvs());

async function headersFor(path: string) {
  vi.resetModules();
  const config = (await import("../../next.config")).default;
  const rules = (await config.headers?.()) ?? [];
  const out = new Map<string, string>();
  for (const rule of rules) {
    const prefix = rule.source.replace("/:path*", "");
    if (path.startsWith(prefix)) for (const h of rule.headers) out.set(h.key, h.value);
  }
  return out;
}

describe("en-têtes de sécurité", () => {
  it("production : politique de contenu stricte, Stripe seule exception", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const csp = (await headersFor("/")).get("Content-Security-Policy") ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("connect-src 'self' https://api.stripe.com");
    expect(csp).toContain("frame-ancestors 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("form-action 'self'");
  });

  it("partout : HTTPS imposé, pas d'affichage dans un autre site, types respectés", async () => {
    const h = await headersFor("/admin/commandes");
    expect(h.get("Strict-Transport-Security")).toMatch(/max-age=\d+/);
    expect(h.get("X-Frame-Options")).toBe("SAMEORIGIN");
    expect(h.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("pages de suivi : adresse jamais transmise, pas d'indexation", async () => {
    const h = await headersFor("/commande/CMD-1");
    expect(h.get("Referrer-Policy")).toBe("no-referrer");
    expect(h.get("X-Robots-Tag")).toContain("noindex");
  });
});
