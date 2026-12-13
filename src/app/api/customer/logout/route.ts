import { NextRequest, NextResponse } from "next/server";
import { CUSTOMER_COOKIE, getCustomer } from "@/lib/customer-auth";
import { endSession } from "@/lib/sessions";

export async function POST(req: NextRequest) {
  // La session est supprimée en base : le jeton ne vaut plus rien, même copié ailleurs.
  const auth = await getCustomer(req);
  if (auth) await endSession(auth.sid);
  const response = NextResponse.json({ message: "Déconnexion réussie" });
  response.cookies.delete(CUSTOMER_COOKIE);
  return response;
}
