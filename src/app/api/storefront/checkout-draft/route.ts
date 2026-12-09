import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCustomer } from "@/lib/customer-auth";
import { priceCartLines, type CartLineInput } from "@/lib/cart-pricing";
import { recordCustomer } from "@/lib/customers";

/**
 * POST — le client a rempli son contact (étape 1 du checkout) : son panier est
 * gardé comme « panier abandonné » (jusqu'à sa commande) et il entre dans la
 * base clients. Visible dans l'admin pour une relance WhatsApp.
 * Ne bloque jamais le checkout : en cas d'erreur, { ok: false }.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
  const attemptKey = text(body?.attemptKey, 80);
  const prenom = text(body?.prenom, 60);
  const nom = text(body?.nom, 60);
  const email = text(body?.email, 200).toLowerCase();
  // Chiffres uniquement : « +221 77 000 00 00 » et « 770000000 » sont le même numéro.
  const phone = text(body?.telephone, 30).replace(/\D/g, "");
  const ville = text(body?.ville, 80);
  const rawItems = Array.isArray(body?.items) ? (body.items as CartLineInput[]).slice(0, 50) : [];

  if (!/^[A-Za-z0-9_-]{16,80}$/.test(attemptKey) || !prenom || phone.length < 7) {
    return NextResponse.json({ ok: false, message: "Informations incomplètes" }, { status: 400 });
  }

  try {
    await recordCustomer({ name: `${prenom} ${nom}`.trim(), email, phone: text(body?.telephone, 30) });

    const items = await priceCartLines(rawItems);
    if (items.length === 0) return NextResponse.json({ ok: true });
    const subtotal = Math.round(items.reduce((sum, item) => sum + item.price * item.quantity, 0));
    const customer = await getCustomer(req);

    const data = {
      prenom,
      nom,
      email: email || null,
      phone,
      ville: ville || null,
      items: items as unknown as object[],
      subtotal,
      customerId: customer?.customerId ?? null,
    };
    const existing = await prisma.abandonedCheckout.findUnique({ where: { attemptKey }, select: { status: true } });
    if (!existing) await prisma.abandonedCheckout.create({ data: { attemptKey, ...data } });
    // Une tentative déjà devenue commande (ou ignorée) n'est plus modifiée.
    else if (existing.status === "open") await prisma.abandonedCheckout.update({ where: { attemptKey }, data });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[checkout-draft]", err);
    return NextResponse.json({ ok: false });
  }
}
