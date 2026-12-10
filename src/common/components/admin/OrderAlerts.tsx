"use client";

import { BRAND } from "@/config/brand";
import { useEffect, useState } from "react";
import myAxios from "@/lib/axios/myAxios";
import { toastMessage } from "@/utils/helper";
import { isIos, isStandaloneApp, urlBase64ToUint8Array } from "@/lib/pwa";
import { Btn } from "@/common/components/admin/kit";

type State = "loading" | "unsupported" | "install" | "denied" | "off" | "on";

/**
 * « 🔔 Alertes de commande » : un bouton active sur ce téléphone les alertes de
 * nouvelle commande et de preuve de paiement (comme l'app Shopify). Sur iPhone,
 * l'admin doit d'abord être ajouté à l'écran d'accueil — la carte explique comment.
 */
export default function OrderAlerts({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!supported) {
        if (!cancelled) setState(isIos() && !isStandaloneApp() ? "install" : "unsupported");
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
      const keyResponse = await fetch("/api/storefront/push/vapid-key");
      if (!keyResponse.ok) throw new Error("Les alertes ne sont pas encore configurées sur le serveur (clés VAPID).");
      const { publicKey } = (await keyResponse.json()) as { publicKey: string };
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
      await myAxios.post("/push", subscription.toJSON());
      setState("on");
      toastMessage("Alertes activées sur ce téléphone", "success");
    } catch (error) {
      toastMessage(error instanceof Error ? error.message : "Activation impossible", "error");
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
        await myAxios.delete("/push", { data: { endpoint: subscription.endpoint } });
        await subscription.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    try {
      const { data } = await myAxios.post<{ phones: number; delivered: number; failed: number; reasons: string[] }>("/push/test");
      if (data.delivered > 0) {
        toastMessage(`Alerte de test envoyée à ${data.delivered} téléphone${data.delivered > 1 ? "s" : ""}${data.failed ? ` (${data.failed} échec)` : ""}`, "success");
      } else if (data.phones === 0) {
        toastMessage("Aucun téléphone n'a les alertes activées : réactivez-les ici.", "error");
      } else {
        toastMessage(`Envoi refusé par le service de notifications : ${data.reasons[0] ?? "erreur inconnue"}`, "error");
      }
    } catch {
      toastMessage("Envoi du test impossible", "error");
    } finally {
      setBusy(false);
    }
  }

  const on = state === "on";

  // Bandeau en haut des pages admin tant que ce téléphone n'a pas les alertes.
  if (compact) {
    if (state === "loading" || state === "on" || state === "unsupported") return null;
    return (
      <div className="mx-4 mt-3 flex items-center gap-3 rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-3 md:mx-6">
        <span className="text-[1.6rem]" aria-hidden>
          🔕
        </span>
        <p className="min-w-0 flex-1 text-[0.88rem] font-semibold leading-snug text-[#1C1917]">
          {state === "install"
            ? `Pour recevoir les alertes : Partager ⬆️ → « Sur l'écran d'accueil », puis ouvrez ${BRAND.shortName} Admin.`
            : state === "denied"
              ? `🚫 Notifications bloquées : Réglages → Notifications → ${BRAND.shortName} Admin.`
              : "Alertes de commande désactivées sur ce téléphone."}
        </p>
        {state === "off" ? (
          <Btn variant="primary" onClick={enable} loading={busy} className="shrink-0">
            🔔 Activer
          </Btn>
        ) : null}
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-3 rounded-2xl border p-4 ${on ? "border-[#BBF7D0] bg-[#F0FDF4]" : "border-[#FDE68A] bg-[#FFFBEB]"}`}>
      <div className="flex items-center gap-3">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white text-[2rem] shadow-sm" aria-hidden>
          {on ? "🔔" : "🔕"}
        </span>
        <div className="min-w-0">
          <p className="text-[1.05rem] font-extrabold text-[#1C1917]">Alertes de commande</p>
          <p className="text-[0.86rem] text-[#57534E]">{on ? "✅ Activées sur ce téléphone" : "🛍️ Nouvelle commande · 🧾 Preuve de paiement"}</p>
        </div>
      </div>

      {state === "install" ? (
        <div className="rounded-xl bg-white p-3 text-[0.9rem] leading-relaxed text-[#1C1917]">
          <p className="font-bold">📲 D&apos;abord, installez l&apos;admin sur l&apos;iPhone :</p>
          <p className="mt-1">
            1️⃣ Touchez <strong>Partager ⬆️</strong> en bas de Safari
          </p>
          <p>
            2️⃣ Choisissez <strong>« Sur l&apos;écran d&apos;accueil »</strong>
          </p>
          <p>
            3️⃣ Ouvrez <strong>{BRAND.shortName} Admin</strong> depuis l&apos;écran d&apos;accueil, puis revenez ici
          </p>
        </div>
      ) : state === "unsupported" ? (
        <p className="text-[0.86rem] text-[#92400E]">
          Ce navigateur ne peut pas recevoir d&apos;alertes. Utilisez Chrome (Android) ou l&apos;admin installé (iPhone).
        </p>
      ) : state === "denied" ? (
        <p className="text-[0.86rem] text-[#92400E]">
          🚫 Les notifications sont bloquées. Autorisez-les dans les réglages du téléphone (Notifications → {BRAND.shortName} Admin), puis rouvrez cette page.
        </p>
      ) : state === "loading" ? null : on ? (
        <div className="flex gap-2">
          <Btn block onClick={test} loading={busy}>
            🔔 Tester
          </Btn>
          <Btn block onClick={disable} disabled={busy}>
            🔕 Désactiver
          </Btn>
        </div>
      ) : (
        <Btn variant="primary" block onClick={enable} loading={busy} className="min-h-14 text-[1.05rem]">
          🔔 Activer les alertes
        </Btn>
      )}
    </div>
  );
}
