/**
 * Fichiers de marque générés depuis src/config/brand.ts :
 * icônes de l'app (boutique + admin), écrans de lancement iPhone/iPad,
 * favicon et page hors connexion. Rendus dans Chromium (Playwright).
 * À relancer après tout changement de nom, logo ou couleurs :  pnpm brand:assets
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { BRAND } from "../src/config/brand.ts";

const devices = JSON.parse(readFileSync("src/lib/splash-devices.json", "utf8"));

const INK = BRAND.colors.ink;
const ACCENT = BRAND.colors.accent;
const SHOP_BG = "#ffffff";
const ADMIN_BG = BRAND.colors.ink;
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const MONO = esc(BRAND.monogram);
const WORD = esc(BRAND.wordmark);

const FONTS = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;800&display=block">`;
const page = (body, bg) => `<!doctype html><html><head>${FONTS}<style>
  html,body{margin:0;height:100%;background:${bg};}
  body{display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:"Plus Jakarta Sans",Arial,sans-serif;text-align:center;}
  .logo{font-weight:800;letter-spacing:-.045em;line-height:1}
  .dot{color:${ACCENT}}
</style></head><body>${body}</body></html>`;

/** Icône boutique : carré noir, « a. ». `safe` : maskable (contenu dans les 80 % centraux). */
const shopIcon = (px, safe) =>
  page(
    `<div style="width:${px}px;height:${px}px;display:flex;align-items:center;justify-content:center;background:${INK}">
       <div class="logo" style="color:#fff;font-size:${Math.round(px * (safe ? 0.5 : 0.62))}px;margin-top:-${Math.round(px * 0.05)}px">${MONO}<span class="dot">.</span></div>
     </div>`,
    INK,
  );

/** Icône admin : carré couleur d'accent, monogramme blanc + bandeau « ADMIN » : on la distingue de la boutique. */
const adminIcon = (px, safe) => {
  const inner = safe ? px * 0.62 : px * 0.8;
  return page(
    `<div style="width:${px}px;height:${px}px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:${ACCENT}">
       <div class="logo" style="color:#fff;font-size:${Math.round(inner * 0.62)}px;margin-top:-${Math.round(inner * 0.06)}px">${MONO}<span style="color:${INK}">.</span></div>
       <div style="margin-top:${Math.round(inner * 0.04)}px;background:${INK};color:#fff;font-weight:800;letter-spacing:.14em;font-size:${Math.round(inner * 0.13)}px;padding:${Math.round(inner * 0.025)}px ${Math.round(inner * 0.09)}px ${Math.round(inner * 0.025)}px ${Math.round(inner * 0.11)}px;border-radius:999px">ADMIN</div>
     </div>`,
    ACCENT,
  );
};

const shopSplash = (w) => {
  const logo = Math.round(Math.min(112, w * 0.26));
  return page(
    `<div style="width:${Math.round(logo * 1.45)}px;height:${Math.round(logo * 1.45)}px;border-radius:${Math.round(logo * 0.34)}px;background:${INK};display:flex;align-items:center;justify-content:center;box-shadow:0 18px 40px rgba(17,17,17,.18)">
       <div class="logo" style="color:#fff;font-size:${Math.round(logo * 0.9)}px;margin-top:-${Math.round(logo * 0.08)}px">${MONO}<span class="dot">.</span></div>
     </div>
     <div class="logo" style="margin-top:${Math.round(logo * 0.42)}px;color:${INK};font-size:${Math.round(logo * 0.62)}px">${WORD}<span class="dot">.</span></div>
     <div style="margin-top:${Math.round(logo * 0.18)}px;max-width:${Math.round(w * 0.8)}px;color:rgba(17,17,17,.55);font-weight:500;font-size:${Math.round(logo * 0.2)}px">${esc(BRAND.tagline)}</div>`,
    SHOP_BG,
  );
};

const adminSplash = (w) => {
  const logo = Math.round(Math.min(112, w * 0.26));
  return page(
    `<div class="logo" style="color:#fff;font-size:${Math.round(logo * 0.75)}px">${WORD}<span class="dot">.</span></div>
     <div style="margin-top:${Math.round(logo * 0.26)}px;background:${ACCENT};color:#fff;font-weight:800;letter-spacing:.3em;font-size:${Math.round(logo * 0.17)}px;padding:${Math.round(logo * 0.07)}px ${Math.round(logo * 0.22)}px ${Math.round(logo * 0.07)}px ${Math.round(logo * 0.28)}px;border-radius:999px">ADMIN</div>
     <div style="margin-top:${Math.round(logo * 0.3)}px;color:rgba(255,255,255,.55);font-weight:500;font-size:${Math.round(logo * 0.2)}px">Belle journée de ventes</div>`,
    ADMIN_BG,
  );
};

mkdirSync("public/splash", { recursive: true });
mkdirSync("public/icons", { recursive: true });
const browser = await chromium.launch();

async function shot(html, width, height, ratio, path) {
  const tab = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: ratio });
  await tab.setContent(html, { waitUntil: "networkidle" });
  await tab.evaluate(() => document.fonts.ready);
  // PNG avec couche alpha (RGBA) : exigé pour le favicon.ico.
  await tab.screenshot({ path, omitBackground: true });
  await tab.close();
}

for (const d of devices) {
  const name = `${d.width * d.ratio}x${d.height * d.ratio}`;
  await shot(shopSplash(d.width), d.width, d.height, d.ratio, `public/splash/shop-${name}.png`);
  await shot(adminSplash(d.width), d.width, d.height, d.ratio, `public/splash/admin-${name}.png`);
}

for (const [kind, render] of [["icon", shopIcon], ["admin", adminIcon]]) {
  for (const [suffix, px, safe] of [["192", 192, false], ["512", 512, false], ["maskable-512", 512, true], ["apple-touch", 180, false]]) {
    await shot(render(px, safe), px, px, 1, `public/icons/${kind}-${suffix}.png`);
  }
}
await shot(
  shopIcon(48, false).replace(/html,body\{margin:0;height:100%;background:[^;]+;\}/, "html,body{margin:0;height:100%;background:transparent;}").replace(
    'background:' + INK + '">',
    'background:' + INK + ';border-radius:10px">',
  ),
  48,
  48,
  1,
  "public/icons/favicon-48.png",
);

// favicon.ico (une image PNG 48 px dans un conteneur ICO).
{
  // ICO : PNG obligatoirement en RGBA (fond de page transparent, coins arrondis).
  const png = readFileSync("public/icons/favicon-48.png");
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(1, 4);
  header.writeUInt8(48, 6); header.writeUInt8(48, 7); header.writeUInt16LE(1, 10); header.writeUInt16LE(32, 12);
  header.writeUInt32LE(png.length, 14); header.writeUInt32LE(22, 18);
  writeFileSync("src/app/favicon.ico", Buffer.concat([header, png]));
}

// Page affichée par l'app quand le réseau est coupé.
writeFileSync(
  "public/offline.html",
  `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Hors connexion — ${esc(BRAND.name)}</title>
<style>
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:${BRAND.colors.background};font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:${INK};text-align:center;padding:24px}
  .logo{font-size:40px;font-weight:800;letter-spacing:-1.5px}.logo span{color:${ACCENT}}
  p{color:#57534e;font-size:16px;line-height:1.5;max-width:320px;margin:12px auto 24px}
  button{background:${INK};color:#fff;border:0;border-radius:999px;padding:14px 28px;font-size:15px;font-weight:700}
</style>
</head>
<body>
  <div>
    <div class="logo">${WORD}<span>.</span></div>
    <p>Pas de connexion internet pour le moment. Vérifiez votre réseau, puis réessayez.</p>
    <button onclick="location.reload()">Réessayer</button>
  </div>
</body>
</html>
`,
);

await browser.close();
console.log(`${BRAND.name} : ${devices.length * 2} écrans de lancement, 9 icônes, favicon et page hors connexion générés`);
