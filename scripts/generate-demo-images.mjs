/**
 * Visuels de démonstration des parfums (seed) : flacons dessinés en SVG sur fonds très clairs,
 * rendus dans Chromium (Playwright). Aucune photo de marque tierce.
 *   pnpm demo:images   →  public/demo/{produits,collections,hero}/*.jpg
 */
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";
import { BRAND } from "../src/config/brand.ts";

const GOLD = BRAND.colors.gold;
const INK = BRAND.colors.ink;
const FONTS = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&family=Inter:wght@500&display=block">`;

/** Flacon de parfum. Coordonnées dans un repère 400 × 600 (le pied du flacon à y = 560). */
function bottle({ shape, liquid, cap, label, sub }, id) {
  const shapes = {
    // Flacon carré classique
    square: { body: "M70 230 h260 a24 24 0 0 1 24 24 v282 a24 24 0 0 1 -24 24 h-260 a24 24 0 0 1 -24 -24 v-282 a24 24 0 0 1 24 -24 z", top: 230, neckW: 70, labelY: 380 },
    // Flacon rond
    round: { body: "M200 236 a162 162 0 1 1 -0.1 0 z", top: 236, neckW: 64, labelY: 400, cy: 398 },
    // Flacon haut et fin
    tall: { body: "M120 170 h160 a20 20 0 0 1 20 20 v350 a20 20 0 0 1 -20 20 h-160 a20 20 0 0 1 -20 -20 v-350 a20 20 0 0 1 20 -20 z", top: 170, neckW: 56, labelY: 360 },
    // Flacon à pans (trapèze)
    facet: { body: "M110 240 h180 l60 300 a20 20 0 0 1 -20 20 h-260 a20 20 0 0 1 -20 -20 z", top: 240, neckW: 64, labelY: 420 },
    // Flacon arrondi en goutte
    drop: { body: "M200 220 C 300 300, 340 380, 340 450 a140 110 0 0 1 -280 0 C 60 380, 100 300, 200 220 z", top: 232, neckW: 50, labelY: 440 },
  };
  const s = shapes[shape];
  const capH = shape === "tall" ? 120 : 96;
  const capW = s.neckW + 46;
  const neckTop = s.top - 26;
  const capTop = neckTop - capH;
  const capFill = cap === "gold" ? `url(#gold-${id})` : cap === "ink" ? `url(#ink-${id})` : `url(#ivory-${id})`;
  const capShape = shape === "round" || shape === "drop"
    ? `<ellipse cx="200" cy="${capTop + capH / 2}" rx="${capW / 2}" ry="${capH / 2}" fill="${capFill}"/>`
    : `<rect x="${200 - capW / 2}" y="${capTop}" width="${capW}" height="${capH}" rx="10" fill="${capFill}"/>`;
  return `
  <defs>
    <linearGradient id="liq-${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${liquid}" stop-opacity=".55"/>
      <stop offset="1" stop-color="${liquid}" stop-opacity=".95"/>
    </linearGradient>
    <linearGradient id="glass-${id}" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#fff" stop-opacity=".75"/>
      <stop offset=".18" stop-color="#fff" stop-opacity=".08"/>
      <stop offset=".75" stop-color="#fff" stop-opacity="0"/>
      <stop offset="1" stop-color="#fff" stop-opacity=".45"/>
    </linearGradient>
    <linearGradient id="gold-${id}" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#8f7553"/><stop offset=".35" stop-color="#e9d6b4"/><stop offset=".6" stop-color="${GOLD}"/><stop offset="1" stop-color="#7d6545"/>
    </linearGradient>
    <linearGradient id="ink-${id}" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#2a1f22"/><stop offset=".4" stop-color="#6d5a5f"/><stop offset="1" stop-color="#2a1f22"/>
    </linearGradient>
    <linearGradient id="ivory-${id}" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#e6ddd2"/><stop offset=".4" stop-color="#ffffff"/><stop offset="1" stop-color="#d9cfc3"/>
    </linearGradient>
    <clipPath id="clip-${id}"><path d="${s.body}"/></clipPath>
    <filter id="blur-${id}"><feGaussianBlur stdDeviation="14"/></filter>
  </defs>
  <ellipse cx="200" cy="566" rx="170" ry="16" fill="${INK}" opacity=".16" filter="url(#blur-${id})"/>
  <rect x="${200 - s.neckW / 2}" y="${neckTop}" width="${s.neckW}" height="34" fill="url(#gold-${id})"/>
  ${capShape}
  <path d="${s.body}" fill="#ffffff" fill-opacity=".55" stroke="#ffffff" stroke-width="3"/>
  <g clip-path="url(#clip-${id})">
    <rect x="0" y="${s.top + 34}" width="400" height="600" fill="url(#liq-${id})"/>
    <rect x="0" y="0" width="400" height="600" fill="url(#glass-${id})"/>
    <rect x="${shape === "facet" ? 128 : shape === "tall" ? 118 : 84}" y="${s.top + 20}" width="14" height="300" rx="7" fill="#fff" opacity=".55"/>
  </g>
  <path d="${s.body}" fill="none" stroke="${INK}" stroke-opacity=".12" stroke-width="2"/>
  ${label ? `
  <g transform="translate(200 ${s.labelY})">
    <rect x="-92" y="-44" width="184" height="88" rx="4" fill="#fffdf9" fill-opacity=".92" stroke="${GOLD}" stroke-width="1.5"/>
    <text y="-12" text-anchor="middle" font-family="Cormorant Garamond" font-weight="600" font-size="15" letter-spacing="5" fill="${GOLD}">${BRAND.wordmark}</text>
    <text y="16" text-anchor="middle" font-family="Cormorant Garamond" font-weight="600" font-size="22" fill="${INK}">${label}</text>
    <text y="34" text-anchor="middle" font-family="Inter" font-weight="500" font-size="8.5" letter-spacing="2" fill="${INK}" fill-opacity=".6">${sub}</text>
  </g>` : ""}`;
}

/** Fond très clair : dégradé doux + reflet + socle facultatif. */
function scene({ w, h, tint, bottles, podium = true, petals = [] }) {
  // Chaque flacon est centré sur `cx` (fraction de la largeur) et posé sur le socle ou le sol.
  const ground = h * (podium ? 0.86 : 0.88);
  const items = bottles
    .map((b, i) => `<g transform="translate(${b.cx * w - 200 * b.scale} ${ground - 560 * b.scale}) scale(${b.scale})">${bottle(b, i)}</g>`)
    .join("");
  const petalSvg = petals
    .map((p) => `<ellipse cx="${p.x}" cy="${p.y}" rx="${p.r}" ry="${p.r * 0.62}" transform="rotate(${p.rot} ${p.x} ${p.y})" fill="${p.c}" opacity=".85"/>`)
    .join("");
  return `<!doctype html><html><head>${FONTS}<style>html,body{margin:0}svg{display:block}</style></head><body>
  <svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <defs>
      <radialGradient id="bg" cx=".5" cy=".38" r=".85">
        <stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#fdfaf6"/><stop offset="1" stop-color="${tint}"/>
      </radialGradient>
      <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${tint}" stop-opacity=".0"/><stop offset="1" stop-color="${tint}" stop-opacity=".7"/>
      </linearGradient>
      <linearGradient id="pod" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#efe6dc"/><stop offset=".45" stop-color="#ffffff"/><stop offset="1" stop-color="#e9ded2"/>
      </linearGradient>
    </defs>
    <rect width="${w}" height="${h}" fill="url(#bg)"/>
    <rect y="${h * 0.7}" width="${w}" height="${h * 0.3}" fill="url(#floor)"/>
    <circle cx="${w * 0.78}" cy="${h * 0.2}" r="${Math.min(w, h) * 0.22}" fill="#fff" opacity=".7"/>
    ${podium ? `<ellipse cx="${w / 2}" cy="${h * 0.86}" rx="${w * 0.3}" ry="${h * 0.045}" fill="url(#pod)"/><rect x="${w * 0.2}" y="${h * 0.86}" width="${w * 0.6}" height="${h * 0.08}" fill="url(#pod)"/><ellipse cx="${w / 2}" cy="${h * 0.94}" rx="${w * 0.3}" ry="${h * 0.045}" fill="#e3d7ca"/><ellipse cx="${w / 2}" cy="${h * 0.86}" rx="${w * 0.3}" ry="${h * 0.045}" fill="#fffdfa"/>` : ""}
    ${petalSvg}
    ${items}
  </svg></body></html>`;
}

const ROSE = "#f2dde2", NUDE = "#e8d9ce", IVORY = "#f1ebe2", LILAC = "#e7def0", PEACH = "#f7e2d3", SAGE = "#e0e7dc";
const petals = (c, list) => list.map(([x, y, r, rot]) => ({ x, y, r, rot, c }));

/** Un flacon centré sur un carré de 1000 px. */
const single = (b, tint, extra = {}) =>
  scene({ w: 1000, h: 1000, tint, bottles: [{ ...b, cx: 0.5, scale: 1.25 }], ...extra });

export const PRODUCTS = {
  "rose-poudree": single({ shape: "square", liquid: "#f0b9c6", cap: "gold", label: "Rose Poudrée", sub: "EAU DE PARFUM" }, ROSE, { petals: petals("#f3c9d3", [[180, 860, 34, 20], [240, 900, 26, -30], [820, 870, 30, 60], [760, 915, 22, 10]]) }),
  "oud-ambre": single({ shape: "facet", liquid: "#c98a4a", cap: "ink", label: "Oud Ambré", sub: "EAU DE PARFUM" }, NUDE),
  "jasmin-nuit": single({ shape: "round", liquid: "#ead79a", cap: "gold", label: "Jasmin Nuit", sub: "EAU DE PARFUM" }, IVORY),
  "vanille-caresse": single({ shape: "drop", liquid: "#e5c39a", cap: "gold", label: "Vanille", sub: "EAU DE PARFUM" }, PEACH),
  "musc-blanc": single({ shape: "tall", liquid: "#eef0f2", cap: "ivory", label: "Musc Blanc", sub: "EAU DE TOILETTE" }, IVORY),
  "fleur-oranger": single({ shape: "square", liquid: "#f6c79f", cap: "ivory", label: "Fleur d’Oranger", sub: "EAU DE TOILETTE" }, PEACH),
  "santal-dore": single({ shape: "facet", liquid: "#d9b067", cap: "gold", label: "Santal Doré", sub: "EAU DE PARFUM" }, NUDE),
  "iris-poudre": single({ shape: "round", liquid: "#cdb8de", cap: "ivory", label: "Iris Poudré", sub: "EAU DE PARFUM" }, LILAC),
  "brume-cheveux": single({ shape: "tall", liquid: "#f5cfd8", cap: "gold", label: "Brume Cheveux", sub: "BRUME PARFUMÉE" }, ROSE),
  "cedre-blanc": single({ shape: "square", liquid: "#c9d5c3", cap: "ink", label: "Cèdre Blanc", sub: "EAU DE PARFUM" }, SAGE),
  "coffret-trio": scene({
    w: 1000, h: 1000, tint: ROSE,
    bottles: [
      { shape: "tall", liquid: "#f0b9c6", cap: "gold", label: "", sub: "", cx: 0.33, scale: 0.85 },
      { shape: "square", liquid: "#e5c39a", cap: "gold", label: "Trio", sub: "DÉCOUVERTE", cx: 0.5, scale: 1.0 },
      { shape: "tall", liquid: "#cdb8de", cap: "gold", label: "", sub: "", cx: 0.67, scale: 0.85 },
    ],
  }),
  "coffret-signature": scene({
    w: 1000, h: 1000, tint: NUDE,
    bottles: [
      { shape: "round", liquid: "#ead79a", cap: "gold", label: "", sub: "", cx: 0.36, scale: 0.9 },
      { shape: "facet", liquid: "#c98a4a", cap: "ink", label: "Signature", sub: "COFFRET", cx: 0.62, scale: 1.0 },
    ],
  }),
};

/** Bannières larges (accueil, mises en avant) : plusieurs flacons, beaucoup d'espace clair à gauche pour le texte. */
const wide = (tint, list) => scene({ w: 1800, h: 1000, tint, podium: false, bottles: list });
export const HERO = {
  "hero-collection": wide(ROSE, [
    { shape: "square", liquid: "#f0b9c6", cap: "gold", label: "Rose Poudrée", sub: "EAU DE PARFUM", cx: 0.62, scale: 1.15 },
    { shape: "round", liquid: "#ead79a", cap: "gold", label: "", sub: "", cx: 0.8, scale: 0.85 },
  ]),
  "hero-oud": wide(NUDE, [
    { shape: "facet", liquid: "#c98a4a", cap: "ink", label: "Oud Ambré", sub: "EAU DE PARFUM", cx: 0.64, scale: 1.15 },
    { shape: "facet", liquid: "#d9b067", cap: "gold", label: "", sub: "", cx: 0.8, scale: 0.8 },
  ]),
  "hero-coffrets": wide(PEACH, [
    { shape: "tall", liquid: "#f0b9c6", cap: "gold", label: "", sub: "", cx: 0.56, scale: 0.9 },
    { shape: "square", liquid: "#e5c39a", cap: "gold", label: "Trio", sub: "DÉCOUVERTE", cx: 0.67, scale: 1.05 },
    { shape: "tall", liquid: "#cdb8de", cap: "gold", label: "", sub: "", cx: 0.78, scale: 0.9 },
  ]),
  "hero-brume": wide(LILAC, [
    { shape: "tall", liquid: "#f5cfd8", cap: "gold", label: "Brume Cheveux", sub: "BRUME PARFUMÉE", cx: 0.66, scale: 1.2 },
    { shape: "round", liquid: "#cdb8de", cap: "ivory", label: "", sub: "", cx: 0.8, scale: 0.75 },
  ]),
};

/** Visuels de collection (format 4:3). */
const coll = (tint, list) => scene({ w: 1200, h: 900, tint, bottles: list });
export const COLLECTIONS = {
  "floraux": coll(ROSE, [
    { shape: "square", liquid: "#f0b9c6", cap: "gold", label: "", sub: "", cx: 0.42, scale: 1.05 },
    { shape: "round", liquid: "#cdb8de", cap: "ivory", label: "", sub: "", cx: 0.62, scale: 0.8 },
  ]),
  "orientaux": coll(NUDE, [
    { shape: "facet", liquid: "#c98a4a", cap: "ink", label: "", sub: "", cx: 0.42, scale: 1.05 },
    { shape: "facet", liquid: "#d9b067", cap: "gold", label: "", sub: "", cx: 0.62, scale: 0.8 },
  ]),
  "frais": coll(SAGE, [
    { shape: "tall", liquid: "#eef0f2", cap: "ivory", label: "", sub: "", cx: 0.44, scale: 1.05 },
    { shape: "square", liquid: "#c9d5c3", cap: "ink", label: "", sub: "", cx: 0.62, scale: 0.75 },
  ]),
  "brumes": coll(LILAC, [
    { shape: "tall", liquid: "#f5cfd8", cap: "gold", label: "", sub: "", cx: 0.5, scale: 1.05 },
  ]),
  "coffrets": coll(PEACH, [
    { shape: "tall", liquid: "#f0b9c6", cap: "gold", label: "", sub: "", cx: 0.36, scale: 0.8 },
    { shape: "square", liquid: "#e5c39a", cap: "gold", label: "", sub: "", cx: 0.5, scale: 0.95 },
    { shape: "tall", liquid: "#cdb8de", cap: "gold", label: "", sub: "", cx: 0.64, scale: 0.8 },
  ]),
  "nouveautes": coll(IVORY, [
    { shape: "round", liquid: "#ead79a", cap: "gold", label: "", sub: "", cx: 0.5, scale: 1.0 },
  ]),
  "best-sellers": coll(PEACH, [
    { shape: "drop", liquid: "#e5c39a", cap: "gold", label: "", sub: "", cx: 0.5, scale: 1.0 },
  ]),
  "promos": coll(ROSE, [
    { shape: "square", liquid: "#f6c79f", cap: "ivory", label: "", sub: "", cx: 0.5, scale: 1.0 },
  ]),
};

const browser = await chromium.launch();
async function render(dir, entries, w, h) {
  mkdirSync(`public/demo/${dir}`, { recursive: true });
  for (const [name, html] of Object.entries(entries)) {
    const tab = await browser.newPage({ viewport: { width: w, height: h } });
    await tab.setContent(html, { waitUntil: "networkidle" });
    await tab.evaluate(() => document.fonts.ready);
    await tab.screenshot({ path: `public/demo/${dir}/${name}.jpg`, type: "jpeg", quality: 86 });
    await tab.close();
  }
}
await render("produits", PRODUCTS, 1000, 1000);
await render("hero", HERO, 1800, 1000);
await render("collections", COLLECTIONS, 1200, 900);
await browser.close();
console.log(`${Object.keys(PRODUCTS).length} produits, ${Object.keys(HERO).length} bannières, ${Object.keys(COLLECTIONS).length} collections générés dans public/demo/`);
