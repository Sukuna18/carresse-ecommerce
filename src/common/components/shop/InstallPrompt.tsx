"use client";

import { BRAND } from "@/config/brand";
import { useEffect, useState } from "react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "install-dismissed-at";
const DISMISS_DAYS = 14;

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function isIos() {
  const ua = navigator.userAgent;
  // iPadOS se présente comme un Mac tactile.
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

/** Navigateurs intégrés d'Instagram / Facebook / TikTok : pas d'« écran d'accueil » possible. */
function inAppBrowser() {
  return /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|Snapchat/i.test(navigator.userAgent);
}

function recentlyDismissed() {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY));
    return Boolean(at) && Date.now() - at < DISMISS_DAYS * 86_400_000;
  } catch {
    return false;
  }
}

/** Icône « Partager » d'iOS (carré + flèche), comme dans la barre de Safari. */
function ShareGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="mx-0.5 inline h-[1.05rem] w-[1.05rem] -translate-y-[1px] text-[#0A84FF]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-label="Partager">
      <path d="M12 3v12" />
      <path d="M8 7l4-4 4 4" />
      <path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
    </svg>
  );
}

/**
 * Bannière « Installez l'application ». Android / Chrome : vrai bouton Installer
 * (beforeinstallprompt). iPhone : Apple n'autorise aucun bouton, on montre les
 * étapes Partager → « Sur l'écran d'accueil ». Masquée une fois installée, et
 * 14 jours après fermeture. Jamais pendant le paiement.
 */
export default function InstallPrompt() {
  const pathname = usePathname();
  const [mode, setMode] = useState<"android" | "ios" | "inapp" | null>(null);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);

  const blocked = /^\/(checkout|commande|panier\/recuperer)/.test(pathname);
  // Fiche produit (mobile) : au-dessus de la barre « Ajouter au panier ».
  const aboveBuyBar = /^\/produits\/[^/]+/.test(pathname);

  useEffect(() => {
    if (isStandalone() || recentlyDismissed()) return;

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
      setMode("android");
    };
    const onInstalled = () => setMode(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    // L'iPhone n'envoie jamais beforeinstallprompt : étapes affichées après un court délai
    // (dans Instagram/Facebook, on explique d'abord d'ouvrir le site dans Safari).
    const timer = isIos() ? window.setTimeout(() => setMode(inAppBrowser() ? "inapp" : "ios"), 3500) : undefined;

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  function dismiss() {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Navigation privée : elle reviendra à la prochaine visite.
    }
    setMode(null);
  }

  async function install() {
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    setDeferred(null);
    if (outcome === "accepted") setMode(null);
    else dismiss();
  }

  if (!mode || blocked) return null;

  return (
    <div
      role="dialog"
      aria-label={`Installer l'application ${BRAND.shortName}`}
      className={`fixed inset-x-3 z-40 mx-auto max-w-[440px] animate-in fade-in slide-in-from-bottom-4 duration-500 lg:bottom-6 ${
        aboveBuyBar ? "bottom-[calc(5rem+env(safe-area-inset-bottom))]" : "bottom-[calc(0.75rem+env(safe-area-inset-bottom))]"
      }`}
    >
      <div className="flex items-center gap-3 rounded-[20px] border border-black/10 bg-white/95 p-3 pr-2 shadow-[0_18px_40px_color-mix(in_srgb,var(--shop-ink)_18%,transparent)] backdrop-blur-md">
        <Image src="/icons/icon-192.png" alt="" width={48} height={48} className="h-12 w-12 shrink-0 rounded-[13px]" />
        <div className="min-w-0 flex-1">
          <p className="text-[0.92rem] font-bold leading-tight text-shop-ink">Installez l&apos;application {BRAND.shortName}</p>
          {mode === "android" ? (
            <p className="mt-0.5 text-[0.78rem] leading-snug text-stone-500">Accès direct depuis votre écran d&apos;accueil, en plein écran.</p>
          ) : mode === "inapp" ? (
            <p className="mt-0.5 text-[0.78rem] leading-snug text-stone-500">Ouvrez ce site dans Safari (menu ••• → « Ouvrir dans le navigateur ») pour l&apos;installer.</p>
          ) : (
            <p className="mt-0.5 text-[0.78rem] leading-snug text-stone-500">
              Touchez <ShareGlyph /> puis « Sur l&apos;écran d&apos;accueil »
            </p>
          )}
        </div>
        {mode === "android" ? (
          <button type="button" onClick={install} className="min-h-10 shrink-0 rounded-full bg-shop-ink px-4 text-[0.84rem] font-bold text-white transition active:scale-95">
            Installer
          </button>
        ) : null}
        <button type="button" onClick={dismiss} aria-label="Fermer" className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-stone-400 transition hover:bg-stone-100">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
