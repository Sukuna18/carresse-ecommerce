import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { jwtKey } from "@/lib/jwt-secret";
import { createSession, sessionActive } from "@/lib/sessions";

export type JWTPayload = {
  userId: number;
  email: string;
  role: string;
  nom: string;
  prenom: string;
  /** Session en base (annulable) : sans elle, le jeton ne vaut rien. */
  sid?: string;
};

const ADMIN_SESSION_DAYS = 7;

/** Ouvre une session admin en base et rend le jeton signé qui la désigne. */
export async function signToken(payload: Omit<JWTPayload, "sid">): Promise<string> {
  const sid = await createSession("admin", payload.userId, ADMIN_SESSION_DAYS);
  return await new SignJWT({ ...payload, sid })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${ADMIN_SESSION_DAYS}d`)
    .sign(jwtKey());
}

export async function verifyToken(token: string): Promise<JWTPayload | null> {
  try {
    const { payload } = await jwtVerify(token, jwtKey());
    // Les jetons clients sont signés avec la même clé : seul un compte de
    // l'équipe (rôle connu + identifiant) ouvre l'admin.
    if (payload.role !== "ADMIN" || typeof payload.userId !== "number") return null;
    // Déconnecté (ou ancien jeton sans session) : refusé, même si la signature est bonne.
    if (!(await sessionActive("admin", payload.sid, payload.userId))) return null;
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
