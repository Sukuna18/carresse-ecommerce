import { prisma } from "@/lib/prisma";

export const ORDER_STATUS_LABELS: Record<string, string> = {
  PENDING: "En attente",
  CONFIRMED: "Confirmée",
  SHIPPED: "Expédiée",
  DELIVERED: "Livrée",
  CANCELLED: "Annulée",
};

const SHIPMENT_LABELS: Record<string, string> = {
  prepared: "Colis préparé",
  assigned: "Livreur assigné",
  picked_up: "Colis récupéré par le livreur",
  in_transit: "Colis en route",
  delivered: "Colis livré",
  failed: "Échec de livraison",
  returned: "Colis retourné",
};

const STATUS_ACTIONS = new Set(["STATUS", "PAYMENT", "ARCHIVE"]);

export type OrderEvent = {
  id: string;
  type: "comment" | "status" | "shipment" | "created" | "update";
  message: string;
  createdAt: Date;
};

/** Historique d'une commande : journal d'audit + événements d'expédition + création. */
export async function getOrderEvents(order: { id: number; createdAt: Date; source?: string | null; shipment?: { id: number } | null }) {
  const [logs, shipmentEvents] = await Promise.all([
    prisma.auditLog.findMany({ where: { entite: "Order", entiteId: order.id }, orderBy: { createdAt: "desc" } }),
    order.shipment
      ? prisma.shipmentEvent.findMany({ where: { shipmentId: order.shipment.id }, orderBy: { createdAt: "desc" } })
      : Promise.resolve([]),
  ]);

  const events: OrderEvent[] = [
    ...logs.map((log) => ({
      id: `log-${log.id}`,
      type: (log.action === "COMMENT"
        ? "comment"
        : STATUS_ACTIONS.has(log.action) || log.action.startsWith("ALERT") || log.details?.startsWith("Statut")
          ? "status"
          : "update") as OrderEvent["type"],
      message: log.details ?? log.action,
      createdAt: log.createdAt,
    })),
    ...shipmentEvents.map((event) => ({
      id: `ship-${event.id}`,
      type: "shipment" as const,
      message: [SHIPMENT_LABELS[event.status] ?? event.status, event.location].filter(Boolean).join(" · "),
      createdAt: event.createdAt,
    })),
    {
      id: "created",
      type: "created",
      message: order.source === "admin" ? "Commande saisie par l'admin (téléphone / boutique)" : "Commande passée sur la boutique en ligne",
      createdAt: order.createdAt,
    },
  ];

  return events.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export function statusMessage(status: string) {
  return `Statut → ${ORDER_STATUS_LABELS[status] ?? status}`;
}
