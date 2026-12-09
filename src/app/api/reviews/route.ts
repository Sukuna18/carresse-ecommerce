import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAuth } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) return NextResponse.json({ message: "Non autorisé" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const approved = searchParams.get("approved");

  const where: Record<string, unknown> = {};
  if (approved === "true") where.approved = true;
  else if (approved === "false") where.approved = false;

  const reviews = await prisma.review.findMany({ where, orderBy: { createdAt: "desc" } });
  return NextResponse.json({ results: reviews, total_elements: reviews.length, total_pages: 1, page_number: 1, page_size: reviews.length, has_next: false });
}