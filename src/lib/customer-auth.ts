import { SignJWT, jwtVerify } from "jose";
import { NextRequest } from "next/server";

const secret = new TextEncoder().encode(
  process.env.JWT_SECRET ?? "senagro-erp-jwt-secret-fallback",
);

export const CUSTOMER_COOKIE = "customer_token";

export type CustomerJWTPayload = {
  customerId: number;
  email: string;
  nom: string;
  prenom: string;
  type: "customer";
};

export async function signCustomerToken(
  payload: Omit<CustomerJWTPayload, "type">,
): Promise<string> {
  return await new SignJWT({ ...payload, type: "customer" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret);
}

export async function verifyCustomerToken(
  token: string,
): Promise<CustomerJWTPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secret);
    if (payload.type !== "customer") return null;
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
