/**
  * Service Worker de la boutique (app installable, page hors connexion, notifications push).
 * Fichier statique dans /public, servi depuis la racine du site.
 */
const OFFLINE_CACHE = "shop-offline-v1";
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  // Copie de la page hors connexion, pour quand le réseau est coupé.
  event.waitUntil(
    caches
      .open(OFFLINE_CACHE)
      .then((cache) => cache.addAll([OFFLINE_URL]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("shop-offline-") && key !== OFFLINE_CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

// Les pages viennent toujours du réseau (prix et stock à jour) ; seulement en
// cas d'échec, on affiche la page hors connexion. Rien d'autre n'est mis en cache.
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE_URL).then((r) => r ?? Response.error())));
});

self.addEventListener("push", (event) => {
  // Toujours afficher une notification : sur iPhone, un push sans notification visible
  // finit par faire couper les alertes par Safari.
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: "", body: event.data ? event.data.text() : "" };
  }
  const title = payload.title || self.registration.scope.replace(/^https?:\/\//, "").replace(/\/$/, "");
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, {
        body: payload.body ?? "",
        icon: payload.icon ?? "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        data: { url: payload.url ?? "/" },
        tag: payload.tag,
        vibrate: [200, 100, 200],
      }),
      // Prévient les pages ouvertes (ex. l'admin recharge ses commandes tout de suite).
      self.clients
        .matchAll({ type: "window", includeUncontrolled: true })
        .then((list) => list.forEach((client) => client.postMessage({ type: "push", tag: payload.tag ?? null }))),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // Seules les pages de ce site peuvent être ouvertes depuis une notification.
  let target = new URL(event.notification.data?.url ?? "/", self.location.origin);
  if (target.origin !== self.location.origin) target = new URL("/", self.location.origin);
  const url = target.href;
  const wantAdmin = target.pathname.startsWith("/admin");

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      // Une fenêtre déjà ouverte dans la même zone (alerte admin → fenêtre admin) :
      // un onglet client n'est jamais détourné.
      const sameArea = clients.find((client) => new URL(client.url).pathname.startsWith("/admin") === wantAdmin);
      if (sameArea && "navigate" in sameArea) {
        return sameArea
          .focus()
          .then((client) => (client || sameArea).navigate(url))
          .catch(() => self.clients.openWindow(url));
      }
      return self.clients.openWindow(url);
    }),
  );
});

self.addEventListener("pushsubscriptionchange", (event) => {
  // Renouvelle l'abonnement s'il expire (côté boutique ; l'admin le réactive depuis l'accueil).
  event.waitUntil(
    fetch("/api/storefront/push/vapid-key")
      .then((r) => r.json())
      .then(({ publicKey }) => {
        const padding = "=".repeat((4 - (publicKey.length % 4)) % 4);
        const raw = atob((publicKey + padding).replace(/-/g, "+").replace(/_/g, "/"));
        const key = Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
        return self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      })
      .then((sub) =>
        fetch("/api/storefront/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(sub.toJSON()),
        }),
      )
      .catch(() => {}),
  );
});
