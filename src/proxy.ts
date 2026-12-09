import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
import {
  canAccessAdminPath,
  canAccessApiPath,
  getDefaultAdminPath,
  isKnownRole,
  isPublicStorefrontPath,
} from "@/lib/access-control";

const secret = new TextEncoder().encode(
  process.env.JWT_SECRET ?? "ecommerce-perso-jwt-secret-change-me"
);

async function getAuthPayload(req: NextRequest) {
  const token = req.cookies.get("auth_token")?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, secret);
    return payload as { role?: string };
  } catch {
    return null;
  }
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith("/api/auth")) {
    return NextResponse.next();
  }

  // Espace client (storefront) : auth gérée par les handlers via customer_token.
  // Jamais soumis au garde admin.
  if (pathname.startsWith("/api/customer")) {
    return NextResponse.next();
  }

  // Facture publique : protégée par son lien signé (HMAC), pas par la session admin.
  if (pathname.startsWith("/api/invoice/")) {
    return NextResponse.next();
  }

  // API storefront publique (toutes méthodes : lecture, commandes, promo…)
  if (pathname.startsWith("/api/storefront")) {
    return NextResponse.next();
  }

  if (isPublicStorefrontPath(pathname, req.method)) {
    return NextResponse.next();
  }

  const payload = await getAuthPayload(req);
  const role = payload?.role;

  if (pathname === "/auth/login") {
    if (isKnownRole(role)) {
      return NextResponse.redirect(new URL(getDefaultAdminPath(role as "ADMIN"), req.url));
    }
    return NextResponse.next();
  }

  if (!payload || !isKnownRole(role)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ message: "Non autorisé" }, { status: 401 });
    }
    return NextResponse.redirect(new URL("/auth/login", req.url));
  }

  if (pathname === "/admin") {
    return NextResponse.redirect(new URL(getDefaultAdminPath(role as "ADMIN"), req.url));
  }

  if (pathname.startsWith("/admin") && !canAccessAdminPath(role, pathname)) {
    return NextResponse.redirect(new URL("/auth/login", req.url));
  }

  if (pathname.startsWith("/api/") && !canAccessApiPath(role, pathname, req.method)) {
    return NextResponse.json({ message: "Accès refusé" }, { status: 403 });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/api/:path*", "/auth/login"],
};