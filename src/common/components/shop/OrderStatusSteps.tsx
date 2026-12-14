import { Check } from "lucide-react";
import { BRAND } from "@/config/brand";
import { TRACKING_STEPS, trackingStep, type TrackingOrder } from "@/lib/import-lots";
import { JOURNEY_STEPS, journeyStep, orderStatusLabel } from "@/lib/order-journey";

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
  return orderStatusLabel(order);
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

/** Suivi sans import : six étapes, chacune avec sa phrase (les étapes atteintes sont cochées). */
function JourneySteps({ order }: { order: StepsOrder }) {
  const current = journeyStep(order);
  return (
    <ol className="relative">
      {JOURNEY_STEPS.map((step, i) => {
        const reached = i <= current;
        return (
          <li key={step.key} className="relative flex gap-4 pb-7 last:pb-0">
            {i < JOURNEY_STEPS.length - 1 ? (
              <span className={"absolute left-[15px] top-9 h-[calc(100%-2.75rem)] w-px " + (i < current ? "bg-shop-accent" : "bg-shop-accent-soft")} />
            ) : null}
            <span
              className={
                "relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[0.85rem] " +
                (reached ? "bg-shop-accent text-white shadow-[0_0_0_4px_var(--shop-accent-soft)]" : "bg-shop-accent-soft/50 text-shop-muted")
              }
            >
              {reached ? <Check size={15} strokeWidth={2.4} /> : i + 1}
            </span>
            <span className="min-w-0 pt-0.5">
              <span className={"block text-[1.05rem] font-semibold " + (reached ? "text-shop-ink" : "text-shop-muted")}>{step.label}</span>
              <span className="mt-1 block text-[0.86rem] text-shop-ink-soft">{step.text}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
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
  if (!BRAND.modules.importLogistics) return <JourneySteps order={order} />;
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
