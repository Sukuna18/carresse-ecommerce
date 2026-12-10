import { prisma } from "@/lib/prisma";

/** Étapes d'une expédition pendant lesquelles le livreur a le colis (ou va le chercher). */
export const ACTIVE_SHIPMENT_STATUSES = ["prepared", "assigned", "picked_up", "in_transit"];

/**
 * Disponibilité automatique des livreurs : « Occupé » dès qu'une livraison lui est confiée,
 * « Disponible » quand il n'en a plus aucune en cours (livrée, échouée, retournée, commande
 * livrée ou annulée). À appeler après tout changement d'expédition ou de commande.
 */
export async function syncLivreurAvailability(ids: (number | null | undefined)[]) {
  const unique = [...new Set(ids.filter((id): id is number => typeof id === "number"))];
  for (const id of unique) {
    const busy = await prisma.shipment.count({
      where: {
        livreurId: id,
        status: { in: ACTIVE_SHIPMENT_STATUSES },
        order: { status: { notIn: ["DELIVERED", "CANCELLED"] } },
      },
    });
    await prisma.livreur.updateMany({ where: { id }, data: { disponible: busy === 0 } });
  }
}

/** Livreur de la commande, s'il y en a un (pour le libérer après une action sur la commande). */
export async function livreurOfOrder(orderId: number) {
  const shipment = await prisma.shipment.findUnique({ where: { orderId }, select: { livreurId: true } });
  return shipment?.livreurId ?? null;
}
