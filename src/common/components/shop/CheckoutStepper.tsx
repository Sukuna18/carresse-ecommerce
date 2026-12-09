"use client";

export type Step = "info" | "livraison" | "paiement" | "confirmation";

export default function CheckoutStepper({ step }: { step: Step }) {
  const steps: { id: Step; label: string; short: string; num: string }[] = [
    { id: "info", label: "Informations", short: "Infos", num: "01" },
    { id: "livraison", label: "Livraison", short: "Livraison", num: "02" },
    { id: "paiement", label: "Paiement", short: "Paiement", num: "03" },
  ];

  const isDone = (id: Step) =>
    step === id ||
    (id === "info" && step !== "info") ||
    (id === "livraison" && step === "paiement");

  return (
    <div className="mb-8 flex w-full items-center gap-1.5 sm:gap-3">
      {steps.map((s, i) => (
        <div
          key={s.id}
          className={
            "flex min-w-0 items-center gap-1.5 sm:gap-2 " +
            (i < steps.length - 1 ? "flex-1" : "")
          }
        >
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span
              className={
                "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[0.55rem] font-bold sm:h-7 sm:w-7 sm:text-[0.58rem] " +
                (isDone(s.id) ? "bg-shop-accent text-white" : "bg-stone-200 text-stone-500")
              }
            >
              {s.num}
            </span>
            <span
              className={
                "text-[0.6rem] font-semibold uppercase tracking-[0.1em] sm:tracking-[0.14em] " +
                (step === s.id ? "text-shop-ink" : "text-stone-400")
              }
            >
              <span className="sm:hidden">{s.short}</span>
              <span className="hidden sm:inline">{s.label}</span>
            </span>
          </div>
          {i < steps.length - 1 && <div className="h-px flex-1 bg-stone-200" />}
        </div>
      ))}
    </div>
  );
}
