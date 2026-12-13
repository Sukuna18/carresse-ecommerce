import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, memoryLimit, TOO_MANY_REQUESTS } from "@/lib/rate-limit";
import { resetPassword } from "@/lib/password-reset";

const schema = z.object({ token: z.string().min(1).max(200), newPassword: z.string().max(500) });

/** POST /api/customer/password/reset { token, newPassword } — page « Nouveau mot de passe ». */
export async function POST(req: NextRequest) {
  // Deviner un jeton (32 octets aléatoires) est hors de portée ; filet large contre le martèlement.
  if (!memoryLimit(`reset-try:${clientIp(req)}`, 150, 15 * 60 * 1000)) {
    return NextResponse.json(TOO_MANY_REQUESTS, { status: 429 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Demande invalide" }, { status: 400 });
  const error = await resetPassword(parsed.data.token, parsed.data.newPassword);
  if (error) return NextResponse.json({ message: error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
