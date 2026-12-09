import { NextResponse } from "next/server";
import { vapidPublicKey } from "@/lib/web-push";

/** GET : clé VAPID publique, pour qu'un navigateur s'abonne aux notifications. */
export async function GET() {
  if (!vapidPublicKey) return NextResponse.json({ message: "Notifications pas encore configurées (clés VAPID)" }, { status: 503 });
  return NextResponse.json({ publicKey: vapidPublicKey });
}
