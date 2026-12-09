import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyAuth } from "@/lib/auth";
import { applyOrderAction, ORDER_ACTIONS, type OrderAction } from "@/lib/order-admin";

/** « Payée » sur des centaines de commandes envoie aussi leurs factures : on laisse le temps. */
export const maxDuration = 300;

const STATUS_ACTION: Record<string, OrderAction> = { SHIPPED: "shipped", DELIVERED: "delivered", CANCELLED: "cancel" };

const schema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(500),
  action: z.enum(ORDER_ACTIONS).optional(),
  /** Ancien format (statut) : converti en action. */
  status: z.string().optional(),
  message: z.string().max(200).nullish(),
});

/**
 * Actions groupées depuis la liste (payée, livrée, archiver, annuler…). Chaque commande suit
 * les mêmes règles que sur sa fiche ; celles auxquelles l'action ne s'applique pas sont
 * ignorées (unpaid : refusées car pas encore payées), une erreur n'arrête pas le lot.
 */
export async function POST(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Sélection invalide" }, { status: 400 });
  const action = parsed.data.action ?? (parsed.data.status ? STATUS_ACTION[parsed.data.status] : undefined);
  if (!action) return NextResponse.json({ message: "Action non autorisée" }, { status: 400 });

  let updated = 0;
  let failed = 0;
  let unpaid = 0;
  for (const id of [...new Set(parsed.data.ids)]) {
    try {
      const result = await applyOrderAction(id, action, {
        author: user.prenom || null,
        message: action.startsWith("alert-") ? parsed.data.message : null,
      });
      if (result === true) updated += 1;
      else if (typeof result === "string") unpaid += 1;
    } catch (error) {
      failed += 1;
      console.error("[orders/bulk]", id, error);
    }
  }
  return NextResponse.json({ updated, failed, unpaid });
}
