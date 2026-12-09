"use client";
import { useEffect } from "react";

/**
 * Enregistre le service worker sur toutes les pages : site installable, page
 * hors connexion, et réception des notifications push.
 */
export default function PwaRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const register = () => navigator.serviceWorker.register("/sw.js").catch(() => {});
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);
  return null;
}
