import { afterEach, describe, expect, it, vi } from "vitest";
import { cartToken, invoicePath, invoiceToken, orderToken, trackingPath, verifyCartToken, verifyInvoiceToken, verifyOrderToken } from "./invoice-link";

afterEach(() => vi.useRealTimers());

describe("liens signés", () => {
  it("le jeton de suivi ouvre sa commande, pas une autre", () => {
    const token = orderToken(42);
    expect(verifyOrderToken(42, token)).toBe(true);
    expect(verifyOrderToken(43, token)).toBe(false);
  });

  it("un jeton modifié ou vide est refusé", () => {
    const token = orderToken(42);
    expect(verifyOrderToken(42, `${token}x`)).toBe(false);
    expect(verifyOrderToken(42, token.replace(/.$/, (c) => (c === "a" ? "b" : "a")))).toBe(false);
    expect(verifyOrderToken(42, "")).toBe(false);
    expect(verifyOrderToken(42, null)).toBe(false);
  });

  it("chaque lien a son usage : un jeton de facture n'ouvre pas le suivi", () => {
    expect(verifyOrderToken(7, invoiceToken(7))).toBe(false);
    expect(verifyInvoiceToken(7, orderToken(7))).toBe(false);
    expect(verifyCartToken(7, orderToken(7))).toBe(false);
  });

  it("la date d'expiration ne peut pas être allongée", () => {
    const token = orderToken(9);
    const [, signature] = token.split(".");
    const later = Math.floor(Date.now() / 1000 + 400 * 86400).toString(36);
    expect(verifyOrderToken(9, `${later}.${signature}`)).toBe(false);
  });

  it("expire : suivi 60 j, facture 90 j, panier 30 j", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const order = orderToken(1);
    const invoice = invoiceToken(1);
    const cart = cartToken(1);
    vi.setSystemTime(new Date("2026-02-15T00:00:00Z")); // +45 j
    expect(verifyOrderToken(1, order)).toBe(true);
    expect(verifyCartToken(1, cart)).toBe(false);
    vi.setSystemTime(new Date("2026-03-15T00:00:00Z")); // +73 j
    expect(verifyOrderToken(1, order)).toBe(false);
    expect(verifyInvoiceToken(1, invoice)).toBe(true);
  });

  it("construit les chemins publics", () => {
    expect(trackingPath({ id: 3, reference: "CMD-X" })).toMatch(/^\/commande\/CMD-X\?t=[0-9a-z]+\.[\w-]+$/);
    expect(invoicePath(3)).toMatch(/^\/api\/invoice\/3\?t=/);
  });
});
