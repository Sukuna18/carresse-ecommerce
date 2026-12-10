import { NextResponse } from "next/server";
import { reviewSummary } from "@/lib/reviews";

/** GET /api/storefront/reviews/summary — { [slug]: { avg, total } } des avis publiés (étoiles des cartes produit). */
export async function GET() {
  return NextResponse.json(await reviewSummary());
}
