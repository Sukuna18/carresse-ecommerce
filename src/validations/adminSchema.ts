import { z } from "zod";

export const productSchema = z.object({
  name: z.string().min(1, "Le nom est requis"),
  slug: z.string().min(1, "Le slug est requis"),
  subtitle: z.string().min(1, "Le sous-titre est requis"),
  description: z.string().min(1, "La description est requise"),
  price: z.coerce.number().min(1, "Le prix doit être positif"),
  compareAt: z.coerce.number().optional().nullable(),
  priceMad: z.number().positive("Le prix en dirhams doit être positif").optional().nullable(),
  priceEur: z.number().positive("Le prix en euros doit être positif").optional().nullable(),
  compareAtMad: z.number().positive().optional().nullable(),
  compareAtEur: z.number().positive().optional().nullable(),
  badge: z.string().optional().nullable(),
  image: z.string().min(1, "L'image principale est requise"),
  images: z.array(z.string()).default([]),
  category: z.string().min(1, "La catégorie est requise"),
  stock: z.coerce.number().min(0, "Le stock ne peut pas être négatif"),
  disabled: z.boolean().default(false),
  isNew: z.boolean().default(false),
  isBestSeller: z.boolean().default(false),
  isPreorder: z.boolean().default(false),
});
export type ProductFormValues = z.infer<typeof productSchema>;

export const collectionSchema = z.object({
  name: z.string().min(1, "Le nom est requis"),
  slug: z.string().min(1, "Le slug est requis"),
  description: z.string().optional().nullable(),
  image: z.string().min(1, "L'image est requise"),
  productCategory: z.string().optional().nullable(),
  featured: z.boolean().default(false),
  sortOrder: z.coerce.number().min(0).default(0),
});
export type CollectionFormValues = z.infer<typeof collectionSchema>;

export const heroSlideSchema = z.object({
  badge: z.string().optional().nullable(),
  eyebrow: z.string().optional().nullable(),
  title: z.string(),
  copy: z.string().optional().nullable(),
  image: z.string().min(1, "L'image est requise"),
  imagePosition: z.string().default("center"),
  /** Vidéo de la bannière (vide = photo). */
  video: z.string().default(""),
  primaryCtaLabel: z.string().optional().nullable(),
  primaryCtaHref: z.string().optional().nullable(),
  secondaryCtaLabel: z.string().optional().nullable(),
  secondaryCtaHref: z.string().optional().nullable(),
  active: z.boolean().default(true),
  sortOrder: z.coerce.number().min(0).default(0),
})
  // Une vidéo peut se passer de titre ; une photo, non.
  .refine((slide) => slide.video !== "" || slide.title.trim() !== "", { message: "Le titre est requis", path: ["title"] });
export type HeroSlideFormValues = z.infer<typeof heroSlideSchema>;

export const spotlightSchema = z.object({
  badge: z.string().optional().nullable(),
  title: z.string().min(1, "Le titre est requis"),
  copy: z.string().optional().nullable(),
  image: z.string().min(1, "L'image est requise"),
  primaryCtaLabel: z.string().optional().nullable(),
  primaryCtaHref: z.string().optional().nullable(),
  secondaryCtaLabel: z.string().optional().nullable(),
  secondaryCtaHref: z.string().optional().nullable(),
  active: z.boolean().default(true),
});
export type SpotlightFormValues = z.infer<typeof spotlightSchema>;

export const promoSchema = z.object({
  code: z.string().min(1, "Le code est requis"),
  type: z.enum(["percent", "fixed"]),
  value: z.coerce.number().min(1, "La valeur doit être positive"),
  minOrder: z.coerce.number().optional().nullable(),
  maxUses: z.coerce.number().optional().nullable(),
  expiresAt: z.string().optional().nullable(),
  active: z.boolean().default(true),
});
export type PromoFormValues = z.infer<typeof promoSchema>;

export const livreurSchema = z.object({
  nom: z.string().min(1, "Le nom est requis"),
  telephone: z.string().min(1, "Le téléphone est requis"),
  zones: z.string().min(1, "Au moins une zone est requise"),
  notes: z.string().optional().nullable(),
});
export type LivreurFormValues = z.infer<typeof livreurSchema>;