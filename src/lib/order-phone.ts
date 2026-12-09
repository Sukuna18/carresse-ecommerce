import { prisma } from "@/lib/prisma";

/** Les 9 derniers chiffres : le même numéro quel que soit son format (+221, espaces…). */
export function phoneTail(phone: string) {
  return phone.replace(/\D/g, "").slice(-9);
}

/**
 * Ids des commandes dont le téléphone, chiffres seuls, contient `digits` (les numéros
 * sont enregistrés tels que saisis : « +221 77 123 45 67 »).
 */
export async function orderIdsByPhone(digits: string, take = 500): Promise<number[]> {
  const clean = digits.replace(/\D/g, "");
  if (clean.length < 4) return [];
  const rows = await prisma.$queryRaw<{ id: number }[]>`
    SELECT id FROM "orders"
    WHERE strpos(regexp_replace("telephone", '[^0-9]', '', 'g'), ${clean}) > 0
    ORDER BY "createdAt" DESC
    LIMIT ${take}`;
  return rows.map((row) => Number(row.id));
}
