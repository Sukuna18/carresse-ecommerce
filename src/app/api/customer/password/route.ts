import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCustomer } from "@/lib/customer-auth";
import bcrypt from "bcryptjs";

export async function PUT(req: NextRequest) {
  const auth = await getCustomer(req);
  if (!auth) return NextResponse.json({ message: "Non authentifié" }, { status: 401 });

  const { currentPassword, newPassword } = await req.json();
  if (!currentPassword || !newPassword) {
    return NextResponse.json({ message: "Mot de passe actuel et nouveau requis" }, { status: 400 });
  }
  if (String(newPassword).length < 6) {
    return NextResponse.json({ message: "Nouveau mot de passe : 6 caractères minimum" }, { status: 400 });
  }

  const customer = await prisma.customer.findUnique({ where: { id: auth.customerId } });
  if (!customer) return NextResponse.json({ message: "Introuvable" }, { status: 404 });

  const valid = await bcrypt.compare(currentPassword, customer.password);
  if (!valid) {
    return NextResponse.json({ message: "Mot de passe actuel incorrect" }, { status: 401 });
  }

  const hashed = await bcrypt.hash(newPassword, 10);
  await prisma.customer.update({ where: { id: customer.id }, data: { password: hashed } });

  return NextResponse.json({ message: "Mot de passe mis à jour" });
}
