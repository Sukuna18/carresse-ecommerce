/**
 * E-mails transactionnels via l'API HTTP de Resend (sans SDK).
 * Env : RESEND_API_KEY, MAIL_FROM (ex. « Shop <commandes@ton-domaine.com> »), MAIL_REPLY_TO (optionnel).
 */
export type EmailAttachment = { filename: string; content: Buffer };

export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
}

export async function sendEmail(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachments?: EmailAttachment[];
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  if (!emailConfigured()) return { ok: false, error: "Envoi d'e-mails non configuré (RESEND_API_KEY / MAIL_FROM)" };

  const payload = {
    from: process.env.MAIL_FROM,
    to: [input.to],
    subject: input.subject,
    html: input.html,
    text: input.text,
    ...(process.env.MAIL_REPLY_TO ? { reply_to: process.env.MAIL_REPLY_TO } : {}),
    ...(input.attachments?.length
      ? { attachments: input.attachments.map((f) => ({ filename: f.filename, content: f.content.toString("base64") })) }
      : {}),
  };

  // Une seule nouvelle tentative en cas de limite de débit (offre gratuite).
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20_000),
    });
    const data = (await response.json().catch(() => ({}))) as { id?: string; message?: string };
    if (response.ok && data.id) return { ok: true, id: data.id };
    if (response.status === 429 && attempt === 0) {
      await new Promise((r) => setTimeout(r, 1200));
      continue;
    }
    return { ok: false, error: data.message ?? `Erreur Resend (${response.status})` };
  }
  return { ok: false, error: "Erreur Resend" };
}
