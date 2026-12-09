import type { Order } from "../commandes/order-shared";

export type { Order };

export interface Livreur {
  id: number;
  nom: string;
  telephone: string;
  zones: string[];
  disponible: boolean;
  actif: boolean;
  notes?: string | null;
  _count?: { livraisons: number };
}

export interface Shipment {
  id: number;
  orderId: number;
  trackingNumber: string | null;
  status: string;
  notes: string | null;
  assignedAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
  order: Order;
  livreur: Livreur | null;
}

export interface LogisticsData {
  toPrep: Order[];
  inProgress: Shipment[];
  livreurs: Livreur[];
}
