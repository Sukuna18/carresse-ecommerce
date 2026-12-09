import { NextResponse } from "next/server";
import { CUSTOMER_COOKIE } from "@/lib/customer-auth";

export async function POST() {
  const response = NextResponse.json({ message: "Déconnexion réussie" });
  response.cookies.delete(CUSTOMER_COOKIE);
  return response;
}
