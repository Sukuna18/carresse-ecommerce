"use client";
import { BRAND } from "@/config/brand";
import { useEffect, useState } from "react";
import { Bell, BellOff, Loader2 } from "lucide-react";
import { toastMessage } from "@/utils/helper";
import { isIos, isStandaloneApp, urlBase64ToUint8Array } from "@/lib/pwa";

type State = "loading" | "hidden" | "install" | "denied" | "off" | "on";

/** « 🔔 Recevoir nos offres » : notifications push de la boutique (promos, nouveautés). */
export default function PushOptIn() {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!supported) {
        // Sur iPhone, les notifications ne marchent qu'une fois le site ajouté à l'écran d'accueil.
        if (!cancelled) setState(isIos() && !isStandaloneApp() ? "install" : "hidden");
        return;
      }
      const key = await fetch("/api/storefront/push/vapid-key").catch(() => null);
      if (!key?.ok) {
        if (!cancelled) setState("hidden");
        return;
      }
      if (Notification.permission === "denied") {
        if (!cancelled) setState("denied");
        return;
      }
      const registration = await navigator.serviceWorker.register("/sw.js").catch(() => null);
      const existing = await registration?.pushManager.getSubscription().catch(() => null);
      if (!cancelled) setState(existing && Notification.permission === "granted" ? "on" : "off");
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function enable() {
    setBusy(true);
    try {
      const { publicKey } = (await (await fetch("/api/storefront/push/vapid-key")).json()) as { publicKey: string };
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) }));
      const saved = await fetch("/api/storefront/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription.toJSON()),
      });
      if (!saved.ok) throw new Error();
      setState("on");
      toastMessage("Vous recevrez nos offres et nouveautés", "success");
    } catch {
      toastMessage("Activation impossible, réessayez", "error");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await fetch("/api/storefront/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        await subscription.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  if (state === "loading" || state === "hidden") return null;

  return (
    <div className="mb-6 flex items-start gap-3 rounded-2xl bg-white p-4 ring-1 ring-shop-line">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-shop-accent-soft text-shop-accent">
        {state === "on" ? <Bell size={20} /> : <BellOff size={20} />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-shop-ink">{state === "on" ? "Notifications activées" : "Recevoir nos offres"}</p>
        {state === "install" ? (
          <p className="mt-0.5 text-xs leading-relaxed text-shop-muted">
            Sur iPhone : touchez <strong>Partager ⬆️</strong> puis <strong>« Sur l&apos;écran d&apos;accueil »</strong>, ouvrez {BRAND.shortName} depuis
            l&apos;icône, et revenez ici.
          </p>
        ) : state === "denied" ? (
          <p className="mt-0.5 text-xs text-shop-muted">Notifications bloquées : autorisez-les dans les réglages du téléphone.</p>
        ) : (
          <p className="mt-0.5 text-xs text-shop-muted">
            {state === "on" ? "Promos, nouveautés et arrivages sur ce téléphone." : "Promos, nouveautés et arrivages, directement sur votre téléphone."}
          </p>
        )}
      </div>
      {state === "off" || state === "on" ? (
        <button
          type="button"
          disabled={busy}
          onClick={state === "on" ? disable : enable}
          className={
            "flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold disabled:opacity-60 " +
            (state === "on" ? "border border-shop-line text-shop-ink-soft" : "bg-shop-ink text-white hover:bg-shop-accent")
          }
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : null}
          {state === "on" ? "Désactiver" : "🔔 Activer"}
        </button>
      ) : null}
    </div>
  );
}
