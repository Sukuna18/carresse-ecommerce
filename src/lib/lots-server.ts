import { prisma } from "@/lib/prisma";
import { LOT_STATUS_LABELS, type LotStatus } from "@/lib/import-lots";
import { trackingPath } from "@/lib/invoice-link";

/** Ajoute à chaque commande son lien de suivi signé (messages WhatsApp aux clients). */
export function withTrackPaths<T extends { orders: { id: number; reference: string }[] }>(lot: T) {
  return { ...lot, orders: lot.orders.map((o) => ({ ...o, trackPath: trackingPath(o) })) };
}

const LOT_ORDER_SELECT = {
  id: true,
  reference: true,
  number: true,
  prenom: true,
  nom: true,
  telephone: true,
  email: true,
  ville: true,
  total: true,
  status: true,
  paymentStatus: true,
  shippingWeight: true,
  createdAt: true,
} as const;

export const lotInclude = { orders: { select: LOT_ORDER_SELECT, orderBy: { createdAt: "asc" as const } } };

/** Inscrit un événement dans l'historique de chaque commande du lot. */
export async function logLotEvent(orderIds: number[], details: string) {
  if (orderIds.length === 0) return;
  await prisma.auditLog.createMany({
    data: orderIds.map((entiteId) => ({ action: "LOT", entite: "Order", entiteId, details })),
  });
}

export function lotStatusMessage(lotName: string, status: LotStatus) {
  return `${LOT_STATUS_LABELS[status]} (lot ${lotName})`;
}
