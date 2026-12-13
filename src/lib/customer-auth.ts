import { SignJWT, jwtVerify } from "jose";
import { NextRequest } from "next/server";
import { jwtKey } from "@/lib/jwt-secret";
import { createSession, sessionActive } from "@/lib/sessions";

export const CUSTOMER_COOKIE = "customer_token";

export type CustomerJWTPayload = {
  customerId: number;
  email: string;
  nom: string;
  prenom: string;
  type: "customer";
  /** Session en base (annulable). */
  sid?: string;
};

const CUSTOMER_SESSION_DAYS = 30;

export async function signCustomerToken(
  payload: Omit<CustomerJWTPayload, "type" | "sid">,
): Promise<string> {
  const sid = await createSession("client", payload.customerId, CUSTOMER_SESSION_DAYS);
  return await new SignJWT({ ...payload, type: "customer", sid })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${CUSTOMER_SESSION_DAYS}d`)
    .sign(jwtKey());
}

export async function verifyCustomerToken(
  token: string,
): Promise<CustomerJWTPayload | null> {
  try {
    const { payload } = await jwtVerify(token, jwtKey());
    if (payload.type !== "customer") return null;
    if (!(await sessionActive("client", payload.sid, payload.customerId))) return null;
    return payload as unknown as CustomerJWTPayload;
  } catch {
    return null;
  }
}

/** Récupère le client authentifié depuis la requête (cookie ou header). */
export async function getCustomer(
  req: NextRequest,
): Promise<CustomerJWTPayload | null> {
  const token =
    req.cookies.get(CUSTOMER_COOKIE)?.value ??
    req.headers.get("authorization")?.replace("Bearer ", "");
  if (!token) return null;
  return verifyCustomerToken(token);
}
