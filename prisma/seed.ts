import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

try { process.loadEnvFile(".env"); } catch {}
try { process.loadEnvFile(".env.local"); } catch {}

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
  ssl: process.env.DATABASE_URL?.includes("neon.tech") ? { rejectUnauthorized: false } : undefined,
});
const prisma = new PrismaClient({ adapter });

const img = (dir: string, name: string) => `/demo/${dir}/${name}.jpg`;

async function main() {
  // --- Collections (upsert par slug) ---
  // Nouveautés / Best-sellers / Promos se remplissent d'après les drapeaux des produits ;
  // les autres d'après la catégorie du produit (productCategory).
  const collections = [
    { slug: "nouveautes", name: "Nouveautés", description: "Les dernières créations de la maison.", productCategory: null, featured: true, sortOrder: 0, image: img("collections", "nouveautes") },
    { slug: "best-sellers", name: "Best-sellers", description: "Les parfums préférés de nos clientes.", productCategory: null, featured: true, sortOrder: 1, image: img("collections", "best-sellers") },
    { slug: "promos", name: "Promotions", description: "Nos parfums à prix doux, pour un temps limité.", productCategory: null, featured: false, sortOrder: 2, image: img("collections", "promos") },
    { slug: "floraux", name: "Floraux", description: "Rose, jasmin, iris : des bouquets délicats et féminins.", productCategory: "Floral", featured: true, sortOrder: 3, image: img("collections", "floraux") },
    { slug: "orientaux", name: "Orientaux & boisés", description: "Oud, santal, vanille : des sillages chauds et envoûtants.", productCategory: "Oriental", featured: true, sortOrder: 4, image: img("collections", "orientaux") },
    { slug: "frais", name: "Frais & musqués", description: "Musc blanc, cèdre, fleur d’oranger : la douceur au quotidien.", productCategory: "Frais", featured: true, sortOrder: 5, image: img("collections", "frais") },
    { slug: "brumes", name: "Brumes cheveux", description: "Un souffle d’amour sur vos cheveux, à vaporiser à tout moment.", productCategory: "Brume", featured: true, sortOrder: 6, image: img("collections", "brumes") },
    { slug: "coffrets", name: "Coffrets cadeaux", description: "Des coffrets prêts à offrir, ou à s’offrir.", productCategory: "Coffret", featured: true, sortOrder: 7, image: img("collections", "coffrets") },
  ];
  for (const c of collections) {
    await prisma.collection.upsert({ where: { slug: c.slug }, update: c, create: c });
  }

  // --- Hero slides & spotlights (recréés pour ordre déterministe) ---
  await prisma.heroSlide.deleteMany();
  const heroSlides = [
    { badge: "Nouvelle collection", eyebrow: "Maison CARESSE", title: "L’élégance en flacon", copy: "Des parfums doux et sensuels, pensés pour sublimer chaque instant.", image: img("hero", "hero-collection"), imagePosition: "center", primaryCtaLabel: "Découvrir", primaryCtaHref: "/produits", secondaryCtaLabel: "Les collections", secondaryCtaHref: "/collections", active: true, sortOrder: 0 },
    { badge: "Best-seller", eyebrow: "Coup de cœur", title: "Oud Ambré, le sillage signature", copy: "Un accord chaud d’oud et d’ambre, adouci d’une touche de vanille.", image: img("hero", "hero-oud"), imagePosition: "center", primaryCtaLabel: "Voir le parfum", primaryCtaHref: "/produits/oud-ambre", secondaryCtaLabel: "Orientaux & boisés", secondaryCtaHref: "/collections/orientaux", active: true, sortOrder: 1 },
    { badge: "Coffrets", eyebrow: "Idées cadeaux", title: "Des coffrets prêts à offrir", copy: "Trios découverte et coffrets signature, emballés avec soin.", image: img("hero", "hero-coffrets"), imagePosition: "center", primaryCtaLabel: "Voir les coffrets", primaryCtaHref: "/collections/coffrets", secondaryCtaLabel: null, secondaryCtaHref: null, active: true, sortOrder: 2 },
    { badge: "Nouveauté", eyebrow: "Brume cheveux", title: "Un souffle d’amour sur vos cheveux", copy: "Une brume légère à la rose poudrée qui parfume et adoucit la chevelure.", image: img("hero", "hero-brume"), imagePosition: "center", primaryCtaLabel: "Découvrir la brume", primaryCtaHref: "/produits/brume-cheveux", secondaryCtaLabel: null, secondaryCtaHref: null, active: true, sortOrder: 3 },
  ];
  for (const h of heroSlides) {
    await prisma.heroSlide.create({ data: h });
  }

  await prisma.spotlight.deleteMany();
  const spotlights = [
    { badge: "Coup de projecteur", title: "Rose Poudrée, la caresse d’un bouquet", copy: "Notre parfum le plus adopté : rose, pivoine et musc blanc.", image: img("hero", "hero-collection"), primaryCtaLabel: "Acheter", primaryCtaHref: "/produits/rose-poudree", secondaryCtaLabel: null, secondaryCtaHref: null, active: true },
    { badge: "Promotion", title: "Fleur d’Oranger à -19 %", copy: "Une eau fraîche et lumineuse à prix doux. Offre limitée.", image: img("hero", "hero-coffrets"), primaryCtaLabel: "J’en profite", primaryCtaHref: "/produits/fleur-oranger", secondaryCtaLabel: null, secondaryCtaHref: null, active: true },
    { badge: "Édition limitée", title: "Le coffret Signature", copy: "Nos deux parfums phares réunis dans un écrin doré. Quantités limitées.", image: img("hero", "hero-oud"), primaryCtaLabel: "Découvrir", primaryCtaHref: "/produits/coffret-signature", secondaryCtaLabel: null, secondaryCtaHref: null, active: true },
  ];
  for (const s of spotlights) {
    await prisma.spotlight.create({ data: s });
  }

  // --- Produits (upsert par slug) ---
  const products = [
    { slug: "rose-poudree", name: "Rose Poudrée", subtitle: "Eau de parfum 50 ml", description: "Un bouquet de rose et de pivoine posé sur un fond de musc blanc. Doux, poudré et terriblement féminin.", price: 28000, compareAt: null, badge: "Best-seller", category: "Floral", stock: 40, isNew: false, isBestSeller: true },
    { slug: "jasmin-nuit", name: "Jasmin Nuit", subtitle: "Eau de parfum 50 ml", description: "Le jasmin sambac s’épanouit sur des notes de fleur de tiaré et de bois de santal, pour un sillage lumineux.", price: 30000, compareAt: null, badge: null, category: "Floral", stock: 25, isNew: false, isBestSeller: false },
    { slug: "iris-poudre", name: "Iris Poudré", subtitle: "Eau de parfum 50 ml", description: "Iris, violette et amande douce : un parfum élégant et réconfortant, comme une caresse.", price: 32000, compareAt: null, badge: "Nouveau", category: "Floral", stock: 18, isNew: true, isBestSeller: false },
    { slug: "oud-ambre", name: "Oud Ambré", subtitle: "Eau de parfum 100 ml", description: "Un accord intense d’oud et d’ambre, adouci par la vanille. Un sillage chaud qui tient toute la journée.", price: 45000, compareAt: 52000, badge: "Premium", category: "Oriental", stock: 12, isNew: false, isBestSeller: true },
    { slug: "santal-dore", name: "Santal Doré", subtitle: "Eau de parfum 75 ml", description: "Bois de santal crémeux, cardamome et fève tonka : chaleureux et raffiné.", price: 38000, compareAt: null, badge: "Nouveau", category: "Oriental", stock: 15, isNew: true, isBestSeller: false },
    { slug: "vanille-caresse", name: "Vanille Caresse", subtitle: "Eau de parfum 50 ml", description: "Une vanille gourmande et sensuelle, relevée de caramel et de musc ambré.", price: 26000, compareAt: null, badge: "Best-seller", category: "Oriental", stock: 35, isNew: false, isBestSeller: true },
    { slug: "musc-blanc", name: "Musc Blanc", subtitle: "Eau de toilette 100 ml", description: "La douceur d’une peau propre : musc blanc, fleur de coton et pointe de poire.", price: 22000, compareAt: null, badge: null, category: "Frais", stock: 50, isNew: false, isBestSeller: false },
    { slug: "fleur-oranger", name: "Fleur d’Oranger", subtitle: "Eau de toilette 50 ml", description: "Néroli, fleur d’oranger et bergamote : une eau fraîche et ensoleillée pour tous les jours.", price: 19500, compareAt: 24000, badge: "Promo", category: "Frais", stock: 30, isNew: false, isBestSeller: false },
    { slug: "cedre-blanc", name: "Cèdre Blanc", subtitle: "Eau de parfum 50 ml", description: "Cèdre, thé vert et musc : un parfum frais et apaisant, à partager.", price: 27000, compareAt: null, badge: "Nouveau", category: "Frais", stock: 20, isNew: true, isBestSeller: false },
    { slug: "brume-cheveux", name: "Brume Cheveux Rose Poudrée", subtitle: "Brume parfumée cheveux 100 ml", description: "Un souffle d’amour sur vos cheveux : une brume légère qui parfume et adoucit, sans alourdir.", price: 15000, compareAt: null, badge: "Nouveau", category: "Brume", stock: 60, isNew: true, isBestSeller: true },
    { slug: "coffret-trio", name: "Coffret Trio Découverte", subtitle: "3 × 10 ml", description: "Rose Poudrée, Vanille Caresse et Iris Poudré en format voyage, pour trouver votre parfum.", price: 35000, compareAt: 42000, badge: "Coffret", category: "Coffret", stock: 20, isNew: false, isBestSeller: false },
    { slug: "coffret-signature", name: "Coffret Signature", subtitle: "Jasmin Nuit 50 ml + Oud Ambré 50 ml", description: "Nos deux parfums phares réunis dans un écrin doré. Le cadeau idéal.", price: 62000, compareAt: 70000, badge: "Édition limitée", category: "Coffret", stock: 8, isNew: false, isBestSeller: false },
  ].map((p) => ({ ...p, image: img("produits", p.slug), images: [img("produits", p.slug)] }));
  for (const p of products) {
    await prisma.product.upsert({ where: { slug: p.slug }, update: p, create: p });
  }

  // --- Liens produits ↔ collections (les pages collection lisent la relation directe) ---
  const saved = await prisma.product.findMany({ where: { slug: { in: products.map((p) => p.slug) } } });
  for (const c of collections) {
    const matched = saved.filter((p) => {
      if (c.slug === "nouveautes") return p.isNew;
      if (c.slug === "best-sellers") return p.isBestSeller;
      if (c.slug === "promos") return p.compareAt !== null;
      return p.category === c.productCategory;
    });
    await prisma.collection.update({
      where: { slug: c.slug },
      data: { products: { set: matched.map((p) => ({ id: p.id })) } },
    });
  }

  // --- Avis clients (créés une seule fois) ---
  const reviews = [
    { productSlug: "rose-poudree", prenom: "Awa", rating: 5, body: "Un parfum doux et féminin, je reçois des compliments à chaque fois !" },
    { productSlug: "rose-poudree", prenom: "Fatou", rating: 5, body: "Tient toute la journée, et le flacon est magnifique." },
    { productSlug: "oud-ambre", prenom: "Mariama", rating: 4, body: "Intense et chaleureux, parfait pour le soir." },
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