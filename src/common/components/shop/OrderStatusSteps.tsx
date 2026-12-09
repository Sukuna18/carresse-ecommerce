import { Check } from "lucide-react";
import { TRACKING_STEPS, trackingLabel, trackingStep, type TrackingOrder } from "@/lib/import-lots";

export type TrackedLot = {
  status: string;
  mode: string;
  departedAt: string | null;
  eta: string | null;
  arrivedAt: string | null;
  trackingNumber: string | null;
} | null;

export type StepsOrder = TrackingOrder & { createdAt: string; lot?: TrackedLot };

/** Libellé court de l'état de la commande (en-tête de la page de suivi). */
export function orderStateLabel(order: StepsOrder) {
  return trackingLabel(order);
}

const day = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : null;

/** Détail affiché sous chaque étape atteinte (dates, arrivée prévue). */
function stepDetail(key: string, order: StepsOrder, current: number) {
  const lot = order.lot;
  switch (key) {
    case "received":
      return day(order.createdAt);
    case "shipped_china":
      if (!lot?.departedAt) return null;
      return [
        `Partie le ${day(lot.departedAt)}`,
        current === 3 && lot.eta ? `arrivée prévue vers le ${day(lot.eta)}` : null,
      ]
        .filter(Boolean)
        .join(" · ");
    case "arrived":
      return lot?.arrivedAt ? `Le ${day(lot.arrivedAt)}` : null;
    default:
      return null;
  }
}

/** Suivi vertical : de la commande jusqu'à la livraison. */
export default function OrderStatusSteps({ order }: { order: StepsOrder }) {
  if (order.status === "CANCELLED") {
    return (
      <div className="rounded-xl bg-red-50 p-4 text-center text-sm font-semibold text-red-700 ring-1 ring-red-200">
        Cette commande a été annulée.
      </div>
    );
  }
  const current = trackingStep(order);
  const lot = order.lot;

  return (
    <div>
      {current === 3 && lot?.eta ? (
        <p className="mb-4 rounded-xl bg-shop-accent-soft px-4 py-3 text-sm font-semibold text-shop-ink">
          ✈️ Votre colis est en route — arrivée prévue vers le {day(lot.eta)}.
        </p>
      ) : null}
      <ol className="relative">
        {TRACKING_STEPS.map((step, i) => {
          const done = i < current;
          const active = i === current;
          const detail = i <= current ? stepDetail(step.key, order, current) : null;
          return (
            <li key={step.key} className="relative flex gap-3 pb-5 last:pb-0">
              {i < TRACKING_STEPS.length - 1 ? (
                <span className={"absolute left-[11px] top-6 h-[calc(100%-12px)] w-0.5 " + (done ? "bg-shop-accent" : "bg-shop-line")} />
              ) : null}
              <span
                className={
                  "relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[0.7rem] font-bold " +
                  (done
                    ? "bg-shop-accent text-white"
                    : active
                      ? "bg-shop-accent text-white ring-4 ring-shop-accent-soft"
                      : "bg-white text-shop-muted ring-1 ring-shop-line")
                }
              >
                {done ? <Check size={13} strokeWidth={3} /> : i + 1}
              </span>
              <span className="min-w-0 pt-0.5">
                <span className={"block text-sm " + (active ? "font-bold text-shop-ink" : done ? "font-semibold text-shop-ink" : "text-shop-muted")}>
                  {step.label}
                </span>
                {detail ? <span className="block text-xs text-shop-muted">{detail}</span> : null}
              </span>
            </li>
          );
        })}
      </ol>
      {lot?.trackingNumber && current >= 3 ? (
        <p className="mt-4 text-xs text-shop-muted">
          N° de suivi du transport : <span className="font-mono font-semibold text-shop-ink">{lot.trackingNumber}</span>
        </p>
      ) : null}
    </div>
  );
}
