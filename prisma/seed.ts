import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

try { process.loadEnvFile(".env"); } catch {}
try { process.loadEnvFile(".env.local"); } catch {}

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function main() {
  // --- Collections (upsert par slug) ---
  const collections = [
    { slug: "nouveautes", name: "Nouveautés", description: null, productCategory: "Nouveautés", featured: true, sortOrder: 0, image: "https://images.unsplash.com/photo-1556228453-efd6c1ff04f6?w=800" },
    { slug: "best-sellers", name: "Best-sellers", description: null, productCategory: "Best-sellers", featured: true, sortOrder: 1, image: "https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?w=800" },
    { slug: "promos", name: "Promotions", description: null, productCategory: "Promos", featured: false, sortOrder: 2, image: "https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=800" },
    { slug: "soins-visage", name: "Soins visage", description: "Sérums, crèmes et nettoyants pour une peau sublimée.", productCategory: "Soin", featured: true, sortOrder: 3, image: "https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=1200" },
    { slug: "parfums", name: "Parfums", description: "Eaux de parfum aux notes envoûtantes.", productCategory: "Parfum", featured: true, sortOrder: 4, image: "https://images.unsplash.com/photo-1541643600914-78b084683601?w=1200" },
    { slug: "corps-bain", name: "Corps & Bain", description: "Huiles, gommages et rituels pour le corps.", productCategory: "Corps", featured: true, sortOrder: 5, image: "https://images.unsplash.com/photo-1608248597279-f99d160bfcbc?w=1200" },
    { slug: "coffrets-cadeaux", name: "Coffrets cadeaux", description: "Des box pensées pour offrir ou se faire plaisir.", productCategory: "Coffret", featured: true, sortOrder: 6, image: "https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?w=1200" },
  ];
  for (const c of collections) {
    await prisma.collection.upsert({ where: { slug: c.slug }, update: c, create: c });
  }

  // --- Hero slides & spotlights (recréés pour ordre déterministe) ---
  await prisma.heroSlide.deleteMany();
  const heroSlides = [
    { badge: "Nouvelle collection", eyebrow: "Été 2026", title: "Découvrez nos nouveautés", copy: "Une sélection soin et accessoires, livrée chez vous.", image: "https://images.unsplash.com/photo-1556228720-195a672e8a03?w=1800", imagePosition: "center", primaryCtaLabel: "Voir la collection", primaryCtaHref: "/produits", secondaryCtaLabel: "En savoir plus", secondaryCtaHref: "/collections", active: true, sortOrder: 0 },
    { badge: "Best-seller", eyebrow: "Coup de cœur clients", title: "Le sérum qui transforme la peau", copy: "Un concentré de vitamine C pour un teint lumineux, adopté par nos clientes les plus exigeantes.", image: "https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=1800", imagePosition: "center", primaryCtaLabel: "Voir le sérum", primaryCtaHref: "/produits/serum-eclat", secondaryCtaLabel: "Tous les soins", secondaryCtaHref: "/produits", active: true, sortOrder: 1 },
    { badge: "Coffrets", eyebrow: "Idées cadeaux", title: "Des coffrets prêts à offrir", copy: "Duos, box et petites attentions pour sublimer chaque rituel de soin.", image: "https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=1800", imagePosition: "center", primaryCtaLabel: "Explorer les coffrets", primaryCtaHref: "/collections", secondaryCtaLabel: null, secondaryCtaHref: null, active: true, sortOrder: 2 },
    { badge: "Nouveauté", eyebrow: "Collection hiver", title: "Une routine hydratante pour le froid", copy: "Crème jour, masque nourrissant et baume réparateur pour affronter la saison.", image: "https://images.unsplash.com/photo-1541643600914-78b084683601?w=1800", imagePosition: "center", primaryCtaLabel: "Voir la collection", primaryCtaHref: "/collections", secondaryCtaLabel: null, secondaryCtaHref: null, active: true, sortOrder: 3 },
  ];
  for (const h of heroSlides) {
    await prisma.heroSlide.create({ data: h });
  }

  await prisma.spotlight.deleteMany();
  const spotlights = [
    { badge: "Coup de projecteur", title: "Le sérum best-seller", copy: "Adopté par nos clients pour son efficacité visible.", image: "https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=1200", primaryCtaLabel: "Acheter", primaryCtaHref: "/produits/serum-eclat", secondaryCtaLabel: null, secondaryCtaHref: null, active: true },
    { badge: "Promotion", title: "Offre du moment : -17% sur le masque purifiant", copy: "Profitez de notre sélection purifiante à prix réduit. Offre limitée.", image: "https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=1800", primaryCtaLabel: "J'en profite", primaryCtaHref: "/produits/masque-purifiant", secondaryCtaLabel: null, secondaryCtaHref: null, active: true },
    { badge: "Édition limitée", title: "Le coffret signature de la maison", copy: "Une sélection de nos meilleurs soins réunie dans un coffret numéroté. Quantités limitées.", image: "https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?w=1800", primaryCtaLabel: "Découvrir", primaryCtaHref: "/collections", secondaryCtaLabel: null, secondaryCtaHref: null, active: true },
  ];
  for (const s of spotlights) {
    await prisma.spotlight.create({ data: s });
  }

  // --- Produits (upsert par slug) ---
  const products = [
    { slug: "serum-eclat", name: "Sérum Éclat", subtitle: "Sérum visage vitamine C", description: "Un sérum concentré en vitamine C pour un teint lumineux.", price: 12500, compareAt: 15000, badge: "Best-seller", image: "https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=800", category: "Soin", stock: 42, isNew: false, isBestSeller: true },
    { slug: "creme-hydratante", name: "Crème Hydratante", subtitle: "Crème jour 50ml", description: "Hydratation 24h pour tous types de peaux.", price: 9800, compareAt: null, badge: "Nouveau", image: "https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=800", category: "Hydratant", stock: 30, isNew: true, isBestSeller: false },
    { slug: "masque-purifiant", name: "Masque Purifiant", subtitle: "Masque argile 75ml", description: "Purifie et resserre les pores.", price: 7500, compareAt: 9000, badge: "Promo", image: "https://images.unsplash.com/photo-1556228720-195a672e8a03?w=800", category: "Masque", stock: 18, isNew: false, isBestSeller: false },
    { slug: "parfum-oud", name: "Parfum Oud", subtitle: "Eau de parfum 50ml", description: "Un sillage boisé et intense.", price: 32000, compareAt: null, badge: "Premium", image: "https://images.unsplash.com/photo-1541643600914-78b084683601?w=800", category: "Parfum", stock: 12, isNew: true, isBestSeller: false },
    { slug: "huile-corps-nourrissante", name: "Huile Corps Nourrissante", subtitle: "Huile sèche 100ml", description: "Huile sèche enrichie en argan pour hydrater et sublimer la peau sans fini gras.", price: 9500, compareAt: 12000, badge: "Promo", image: "https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?w=800", category: "Corps", stock: 35, isNew: false, isBestSeller: true },
    { slug: "baume-levres-reparateur", name: "Baume Lèvres Réparateur", subtitle: "Baume 15ml", description: "Formule réparatrice au miel et beurre de karité pour des lèvres douces.", price: 3500, compareAt: null, badge: "Nouveau", image: "https://images.unsplash.com/photo-1629198688000-71f23e745b6e?w=800", category: "Soin", stock: 80, isNew: true, isBestSeller: false },
    { slug: "coffret-decouverte", name: "Coffret Découverte", subtitle: "Box 4 miniatures", description: "Une sélection de nos best-sellers en format voyage pour découvrir la maison.", price: 14500, compareAt: 18000, badge: "Coffret", image: "https://images.unsplash.com/photo-1599305445671-ac291c95aaa9?w=800", category: "Coffret", stock: 20, isNew: false, isBestSeller: true },
    { slug: "eau-parfum-jasmin", name: "Eau de Parfum Jasmin", subtitle: "Parfum 50ml", description: "Notes de jasmin, de musc blanc et de bois de santal pour un sillage délicat.", price: 28000, compareAt: null, badge: "Premium", image: "https://images.unsplash.com/photo-1616683693504-3ea7e9ad6fec?w=800", category: "Parfum", stock: 15, isNew: true, isBestSeller: false },
    { slug: "gommage-visage-doux", name: "Gommage Visage Doux", subtitle: "Gommage 60ml", description: "Gommage enzymatique doux qui révèle l’éclat naturel de la peau.", price: 7200, compareAt: 8500, badge: "Promo", image: "https://images.unsplash.com/photo-1601049541289-9b1b7bbbfe19?w=800", category: "Soin", stock: 40, isNew: false, isBestSeller: false },
    { slug: "mousse-nettoyante", name: "Mousse Nettoyante", subtitle: "Nettoyant 150ml", description: "Mousse aérienne au pH équilibré qui nettoie en douceur sans dessécher.", price: 6500, compareAt: null, badge: "Nouveau", image: "https://images.unsplash.com/photo-1556228453-efd6c1ff04f6?w=800", category: "Soin", stock: 55, isNew: true, isBestSeller: false },
  ];
  for (const p of products) {
    await prisma.product.upsert({
      where: { slug: p.slug },
      update: p,
      create: p,
    });
  }

  // --- Avis client (recréé si inexistant pour le sérum) ---
  const reviewCount = await prisma.review.count({ where: { productSlug: "serum-eclat" } });
  if (reviewCount === 0) {
    await prisma.review.create({
      data: { productSlug: "serum-eclat", prenom: "Awa", rating: 5, body: "Sérum incroyable, ma peau est transformée !", photos: [], approved: false },
    });
  }

  // --- Code promo (upsert par code) ---
  await prisma.promoCode.upsert({
    where: { code: "BIENVENUE10" },
    update: { type: "percent", value: 10, minOrder: 5000, maxUses: 100, active: true },
    create: { code: "BIENVENUE10", type: "percent", value: 10, minOrder: 5000, maxUses: 100, active: true },
  });

  console.log("✅ Seed terminé — 7 collections, 4 hero slides, 3 spotlights, 10 produits");
}

main()
  .catch(console.error)
  .finally(async () => { await prisma.$disconnect(); });