import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";

const secret = new TextEncoder().encode(
  process.env.JWT_SECRET ?? "senagro-erp-jwt-secret-fallback"
);

export type JWTPayload = {
  userId: number;
  email: string;
  role: string;
  nom: string;
  prenom: string;
};

export async function signToken(payload: JWTPayload): Promise<string> {
  return await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret);
}

export async function verifyToken(token: string): Promise<JWTPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secret);
    // Les jetons clients sont signés avec la même clé : seul un compte de
    // l'équipe (rôle connu + identifiant) ouvre l'admin.
    if (payload.role !== "ADMIN" || typeof payload.userId !== "number") return null;
    return payload as unknown as JWTPayload;
  } catch {
    return null;
  }
}

export async function getAuthUser(): Promise<JWTPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get("auth_token")?.value;
  if (!token) return null;
  return verifyToken(token);
}

export async function verifyAuth(req: NextRequest): Promise<JWTPayload | null> {
  const token =
    req.cookies.get("auth_token")?.value ??
    req.headers.get("authorization")?.replace("Bearer ", "");

  if (!token) return null;
  return verifyToken(token);
}
