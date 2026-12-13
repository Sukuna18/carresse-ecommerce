import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, HOUR, memoryLimit } from "@/lib/rate-limit";
import { requestPasswordReset } from "@/lib/password-reset";
import { siteOrigin } from "@/lib/site";

const schema = z.object({ email: z.string().trim().toLowerCase().email("Adresse e-mail invalide").max(200) });

/**
 * POST /api/customer/password/forgot { email } — « Mot de passe oublié ».
 * Même réponse que le compte existe ou non ; l'e-mail part après la réponse (même temps de réponse).
 */
export async function POST(req: NextRequest) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ message: parsed.error.issues[0]?.message ?? "Adresse e-mail invalide" }, { status: 400 });
  }
  const { email } = parsed.data;
  // Pas d'inondation d'une boîte : 3 liens par heure et par e-mail. Par IP, seulement un filet
  // très large : chez Orange, presque tous les clients sortent par la même adresse IP.
  if (!memoryLimit(`reset-email:${email}`, 3, HOUR) || !memoryLimit(`reset-ip:${clientIp(req)}`, 150, HOUR)) {
    return NextResponse.json({ message: "Trop de demandes. Réessayez dans une heure." }, { status: 429 });
  }
  const origin = siteOrigin(req.nextUrl.origin);
  after(() => requestPasswordReset(email, origin).catch((error) => console.error("[password-reset]", error)));
  return NextResponse.json({ ok: true });
}
