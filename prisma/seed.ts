import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

try { process.loadEnvFile(".env"); } catch {}
try { process.loadEnvFile(".env.local"); } catch {}

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
  ssl: process.env.DATABASE_URL?.includes("neon.tech") ? { rejectUnauthorized: false } : undefined,
});
const prisma = new PrismaClient({ adapter });

/** Photo Unsplash (licence Unsplash : usage libre, hotlink recommandé). */
const u = (id: string, w = 1000) => `https://images.unsplash.com/photo-${id}?w=${w}&q=80&auto=format&fit=crop`;

const PHOTOS = {
  chanelN5: "1541643600914-78b084683601",
  chanelN5Lit: "1610113233329-1c73b6f7fe98",
  chanelN5Table: "1514348871858-1d3c20902571",
  cocoMademoiselle: "1592945403244-b3fbafd7f539",
  cocoMademoiselleAmbre: "1701291927826-c7775869d822",
  cocoNoir: "1594035910387-fea47794261f",
  cocoNoirRose: "1585386959984-a4155224a1ad",
  chance: "1599342166997-58552e91d9f5",
  chanceTendre: "1588177925144-2fd3e4e7ce57",
  bleuDeChanel: "1523293182086-7651a899d37f",
  missDior: "1678984633768-c4fd5a01732a",
  missDiorPetit: "1458538977777-0549b2370168",
  blackOpium: "1600612253971-422e7f7faeb6",
  laVieEstBelle: "1613521140785-e85e427f8002",
  acquaDiGio: "1619994403073-2cec844b8e63",
  sunDiGioia: "1547887537-6158d64c35b3",
  versaceEros: "1587017539504-67cfbddac569",
};

type Seeded = { slug: string; brand: string; gender: "Femme" | "Homme"; isNew: boolean; isBestSeller: boolean; compareAt: number | null };

async function main() {
  // --- Collections (upsert par slug) ---
  // Le seed relie les produits d'après `match` (relation directe lue par les pages collection).
  const collections: { slug: string; name: string; description: string; productCategory: string | null; featured: boolean; sortOrder: number; image: string; match: (p: Seeded) => boolean }[] = [
    { slug: "nouveautes", name: "Nouveautés", description: "Les derniers parfums arrivés en boutique.", productCategory: null, featured: true, sortOrder: 0, image: u(PHOTOS.missDior, 1200), match: (p) => p.isNew },
    { slug: "best-sellers", name: "Best-sellers", description: "Les parfums préférés de nos clientes et clients.", productCategory: null, featured: true, sortOrder: 1, image: u(PHOTOS.cocoMademoiselle, 1200), match: (p) => p.isBestSeller },
    { slug: "promos", name: "Promotions", description: "Vos parfums préférés à prix doux, pour un temps limité.", productCategory: null, featured: false, sortOrder: 2, image: u(PHOTOS.laVieEstBelle, 1200), match: (p) => p.compareAt !== null },
    { slug: "parfums-femme", name: "Parfums femme", description: "Floraux, gourmands ou chyprés : les grands parfums féminins.", productCategory: "Femme", featured: true, sortOrder: 3, image: u(PHOTOS.chanelN5, 1200), match: (p) => p.gender === "Femme" },
    { slug: "parfums-homme", name: "Parfums homme", description: "Frais, boisés ou ambrés : les incontournables masculins.", productCategory: "Homme", featured: true, sortOrder: 4, image: u(PHOTOS.bleuDeChanel, 1200), match: (p) => p.gender === "Homme" },
    { slug: "chanel", name: "Chanel", description: "N°5, Coco Mademoiselle, Bleu de Chanel : les icônes de la maison.", productCategory: null, featured: true, sortOrder: 5, image: u(PHOTOS.chanelN5Lit, 1200), match: (p) => p.brand === "Chanel" },
    { slug: "dior-ysl-lancome", name: "Dior, YSL & Lancôme", description: "Miss Dior, Black Opium, La Vie est Belle.", productCategory: null, featured: true, sortOrder: 6, image: u(PHOTOS.blackOpium, 1200), match: (p) => ["Dior", "Yves Saint Laurent", "Lancôme"].includes(p.brand) },
  ];
  for (const c of collections) {
    const data = { slug: c.slug, name: c.name, description: c.description, productCategory: c.productCategory, featured: c.featured, sortOrder: c.sortOrder, image: c.image };
    await prisma.collection.upsert({ where: { slug: c.slug }, update: data, create: data });
  }

  // Anciennes collections de démo (visuels dessinés) : retirées.
  await prisma.collection.deleteMany({ where: { slug: { in: ["floraux", "orientaux", "frais", "brumes", "coffrets"] } } });

  // --- Hero slides & spotlights (recréés pour ordre déterministe) ---
  await prisma.heroSlide.deleteMany();
  const heroSlides = [
    { badge: "Best-seller", eyebrow: "Chanel", title: "Coco Mademoiselle", copy: "L’élégance d’un chypre floral, frais et sensuel. Disponible dès maintenant.", image: u(PHOTOS.cocoMademoiselle, 1800), imagePosition: "center", primaryCtaLabel: "Voir le parfum", primaryCtaHref: "/produits/chanel-coco-mademoiselle", secondaryCtaLabel: "Parfums femme", secondaryCtaHref: "/collections/parfums-femme", active: true, sortOrder: 0 },
    { badge: "Icône", eyebrow: "Chanel", title: "N°5, le parfum légendaire", copy: "Un bouquet floral aldéhydé intemporel, symbole d’élégance absolue.", image: u(PHOTOS.chanelN5, 1800), imagePosition: "center", primaryCtaLabel: "Découvrir", primaryCtaHref: "/produits/chanel-n5", secondaryCtaLabel: "Tout Chanel", secondaryCtaHref: "/collections/chanel", active: true, sortOrder: 1 },
    { badge: "Promo", eyebrow: "Lancôme", title: "La Vie est Belle à prix doux", copy: "Iris, praline et vanille : le parfum du bonheur, pour un temps limité.", image: u(PHOTOS.laVieEstBelle, 1800), imagePosition: "center", primaryCtaLabel: "J’en profite", primaryCtaHref: "/produits/lancome-la-vie-est-belle", secondaryCtaLabel: "Toutes les promos", secondaryCtaHref: "/collections/promos", active: true, sortOrder: 2 },
    { badge: "Homme", eyebrow: "Giorgio Armani", title: "Acqua di Giò", copy: "La fraîcheur marine et lumineuse d’un grand classique masculin.", image: u(PHOTOS.acquaDiGio, 1800), imagePosition: "center", primaryCtaLabel: "Voir le parfum", primaryCtaHref: "/produits/armani-acqua-di-gio", secondaryCtaLabel: "Parfums homme", secondaryCtaHref: "/collections/parfums-homme", active: true, sortOrder: 3 },
  ];
  for (const h of heroSlides) {
    await prisma.heroSlide.create({ data: h });
  }

  await prisma.spotlight.deleteMany();
  const spotlights = [
    { badge: "Coup de cœur", title: "Black Opium, l’addiction glamour", copy: "Café noir, fleur d’oranger et vanille : un sillage envoûtant.", image: u(PHOTOS.blackOpium, 1600), primaryCtaLabel: "Acheter", primaryCtaHref: "/produits/ysl-black-opium", secondaryCtaLabel: null, secondaryCtaHref: null, active: true },
    { badge: "Nouveauté", title: "Miss Dior Blooming Bouquet", copy: "Pivoine et rose de Damas : la fraîcheur d’un bouquet tout juste cueilli.", image: u(PHOTOS.missDior, 1600), primaryCtaLabel: "Découvrir", primaryCtaHref: "/produits/miss-dior-blooming-bouquet", secondaryCtaLabel: null, secondaryCtaHref: null, active: true },
    { badge: "Pour lui", title: "Bleu de Chanel", copy: "Un boisé aromatique libre et déterminé, adopté par tous.", image: u(PHOTOS.bleuDeChanel, 1600), primaryCtaLabel: "Voir le parfum", primaryCtaHref: "/produits/bleu-de-chanel", secondaryCtaLabel: null, secondaryCtaHref: null, active: true },
  ];
  for (const s of spotlights) {
    await prisma.spotlight.create({ data: s });
  }

  // --- Produits (upsert par slug) ---
  const catalog = [
    { slug: "chanel-n5", brand: "Chanel", gender: "Femme", name: "Chanel N°5", subtitle: "Eau de parfum 100 ml", description: "Le parfum floral aldéhydé le plus célèbre au monde : rose de mai, jasmin et vanille pour une féminité intemporelle.", price: 115000, compareAt: null, badge: "Icône", photos: [PHOTOS.chanelN5, PHOTOS.chanelN5Lit, PHOTOS.chanelN5Table], stock: 10, isNew: false, isBestSeller: true },
    { slug: "chanel-coco-mademoiselle", brand: "Chanel", gender: "Femme", name: "Chanel Coco Mademoiselle", subtitle: "Eau de parfum 100 ml", description: "Un chypre floral frais et audacieux : orange, rose, jasmin et patchouli.", price: 110000, compareAt: null, badge: "Best-seller", photos: [PHOTOS.cocoMademoiselle, PHOTOS.cocoMademoiselleAmbre], stock: 12, isNew: false, isBestSeller: true },
    { slug: "chanel-coco-noir", brand: "Chanel", gender: "Femme", name: "Chanel Coco Noir", subtitle: "Eau de parfum 100 ml", description: "Un oriental mystérieux et élégant : bergamote, rose, patchouli et fève tonka.", price: 105000, compareAt: null, badge: null, photos: [PHOTOS.cocoNoir, PHOTOS.cocoNoirRose], stock: 6, isNew: false, isBestSeller: false },
    { slug: "chanel-chance-eau-tendre", brand: "Chanel", gender: "Femme", name: "Chanel Chance Eau Tendre", subtitle: "Eau de toilette 100 ml", description: "Fruité et floral, doux et lumineux : pamplemousse, coing, jasmin et musc blanc.", price: 98000, compareAt: 110000, badge: "Promo", photos: [PHOTOS.chance, PHOTOS.chanceTendre], stock: 8, isNew: false, isBestSeller: false },
    { slug: "bleu-de-chanel", brand: "Chanel", gender: "Homme", name: "Bleu de Chanel", subtitle: "Eau de parfum 100 ml", description: "Un boisé aromatique : agrumes, encens, cèdre et santal. L’incontournable masculin.", price: 105000, compareAt: null, badge: "Best-seller", photos: [PHOTOS.bleuDeChanel], stock: 10, isNew: false, isBestSeller: true },
    { slug: "miss-dior-blooming-bouquet", brand: "Dior", gender: "Femme", name: "Miss Dior Blooming Bouquet", subtitle: "Eau de toilette 100 ml", description: "Un bouquet tendre et pétillant : pivoine, rose de Damas et musc blanc.", price: 85000, compareAt: null, badge: "Nouveau", photos: [PHOTOS.missDior, PHOTOS.missDiorPetit], stock: 9, isNew: true, isBestSeller: false },
    { slug: "ysl-black-opium", brand: "Yves Saint Laurent", gender: "Femme", name: "YSL Black Opium", subtitle: "Eau de parfum 90 ml", description: "Un floral gourmand addictif : café noir, fleur d’oranger, jasmin et vanille.", price: 82000, compareAt: null, badge: "Best-seller", photos: [PHOTOS.blackOpium], stock: 14, isNew: false, isBestSeller: true },
    { slug: "lancome-la-vie-est-belle", brand: "Lancôme", gender: "Femme", name: "Lancôme La Vie est Belle", subtitle: "Eau de parfum 100 ml", description: "Le parfum du bonheur : iris, praline, vanille et patchouli.", price: 88000, compareAt: 98000, badge: "Promo", photos: [PHOTOS.laVieEstBelle], stock: 11, isNew: false, isBestSeller: true },
    { slug: "armani-acqua-di-gio", brand: "Giorgio Armani", gender: "Homme", name: "Armani Acqua di Giò", subtitle: "Eau de toilette 100 ml", description: "Frais et marin : bergamote, notes aquatiques, romarin et bois de cèdre.", price: 72000, compareAt: null, badge: null, photos: [PHOTOS.acquaDiGio], stock: 15, isNew: false, isBestSeller: false },
    { slug: "armani-sun-di-gioia", brand: "Giorgio Armani", gender: "Femme", name: "Armani Sun di Gioia", subtitle: "Eau de parfum 100 ml", description: "Solaire et floral : fleur d’oranger, jasmin et notes ambrées.", price: 65000, compareAt: 75000, badge: "Promo", photos: [PHOTOS.sunDiGioia], stock: 7, isNew: true, isBestSeller: false },
    { slug: "versace-eros", brand: "Versace", gender: "Homme", name: "Versace Eros", subtitle: "Eau de toilette 100 ml", description: "Intense et séducteur : menthe, pomme verte, fève tonka et vanille.", price: 60000, compareAt: null, badge: "Nouveau", photos: [PHOTOS.versaceEros], stock: 13, isNew: true, isBestSeller: false },
  ] as const;

  const products = catalog.map((p) => ({
    slug: p.slug, name: p.name, subtitle: p.subtitle, description: p.description,
    price: p.price, compareAt: p.compareAt, badge: p.badge, stock: p.stock,
    isNew: p.isNew, isBestSeller: p.isBestSeller, disabled: false,
    category: p.gender,
    image: u(p.photos[0]),
    images: p.photos.map((id) => u(id)),
  }));
  for (const p of products) {
    await prisma.product.upsert({ where: { slug: p.slug }, update: p, create: p });
  }

  // Anciens parfums de démo (visuels dessinés) : retirés de la boutique.
  await prisma.product.updateMany({
    where: { slug: { in: ["rose-poudree", "jasmin-nuit", "iris-poudre", "oud-ambre", "santal-dore", "vanille-caresse", "musc-blanc", "fleur-oranger", "cedre-blanc", "brume-cheveux", "coffret-trio", "coffret-signature"] } },
    data: { disabled: true },
  });

  // --- Liens produits ↔ collections (les pages collection lisent la relation directe) ---
  const saved = await prisma.product.findMany({ where: { slug: { in: catalog.map((p) => p.slug) } } });
  const idOf = new Map(saved.map((p) => [p.slug, p.id]));
  for (const c of collections) {
    const matched = catalog.filter((p) => c.match(p as Seeded));
    await prisma.collection.update({
      where: { slug: c.slug },
      data: { products: { set: matched.map((p) => ({ id: idOf.get(p.slug)! })) } },
    });
  }

  // --- Avis clients (créés une seule fois) ---
  const reviews = [
    { productSlug: "chanel-coco-mademoiselle", prenom: "Awa", rating: 5, body: "Mon parfum préféré, je reçois des compliments à chaque fois !" },
    { productSlug: "chanel-coco-mademoiselle", prenom: "Fatou", rating: 5, body: "Authentique, bien emballé et livré rapidement." },
    { productSlug: "bleu-de-chanel", prenom: "Moussa", rating: 4, body: "Tient toute la journée, parfait pour le bureau." },
  ];
  for (const r of reviews) {
    const exists = await prisma.review.count({ where: { productSlug: r.productSlug, prenom: r.prenom } });
    if (exists === 0) await prisma.review.create({ data: { ...r, photos: [], approved: true } });
  }

  // --- Code promo (upsert par code) ---
  await prisma.promoCode.upsert({
    where: { code: "BIENVENUE10" },
    update: { type: "percent", value: 10, minOrder: 5000, maxUses: 100, active: true },
    create: { code: "BIENVENUE10", type: "percent", value: 10, minOrder: 5000, maxUses: 100, active: true },
  });

  console.log(`✅ Seed terminé — ${collections.length} collections, ${heroSlides.length} bannières, ${spotlights.length} mises en avant, ${products.length} parfums`);
}

main()
  .catch(console.error)
  .finally(async () => { await prisma.$disconnect(); });