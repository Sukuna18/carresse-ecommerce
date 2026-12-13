"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import customerAxios from "@/lib/axios/customerAxios";
import { toastMessage } from "@/utils/helper";

const MIN_LENGTH = 8;
const inputCls =
  "w-full rounded-md border border-stone-300 px-3.5 py-2.5 text-sm text-shop-ink focus:border-shop-accent focus:outline-none focus:ring-1 focus:ring-shop-accent transition-colors";
const labelCls = "mb-1 block text-[0.72rem] font-semibold text-stone-600";
const mainBtn =
  "flex w-full items-center justify-center gap-2 rounded-md bg-shop-accent py-2.5 text-[0.82rem] font-bold text-white transition-colors hover:bg-shop-accent-dark disabled:opacity-60";

/** Page « Nouveau mot de passe », ouverte depuis l'e-mail (comme nadirbeauty). */
export default function ResetPasswordForm() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!token) return;
    if (password.length < MIN_LENGTH) return setError(`Au moins ${MIN_LENGTH} caractères.`);
    if (password !== confirm) return setError("Les deux mots de passe ne correspondent pas.");
    setLoading(true);
    setError(null);
    try {
      await customerAxios.post("/customer/password/reset", { token, newPassword: password });
      toastMessage("Mot de passe changé. Connectez-vous avec le nouveau.", "success");
      router.replace("/compte");
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
          "Ce lien a expiré ou a déjà servi. Demandez un nouveau lien depuis « Mot de passe oublié ».",
      );
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <div className="flex flex-col gap-4 text-center">
        <p className="text-[2.4rem]" aria-hidden>
          ⏳
        </p>
        <p className="text-sm text-stone-600">
          Ce lien a expiré ou n&apos;est plus valable. Demandez un nouveau lien depuis « Mot de passe oublié ».
        </p>
        <Link href="/compte" className={mainBtn}>
          Retour à la connexion
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label className={labelCls} htmlFor="new-password">
          Nouveau mot de passe (8 caractères min.)
        </label>
        <input id="new-password" type="password" autoComplete="new-password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} required />
      </div>
      <div>
        <label className={labelCls} htmlFor="confirm-password">
          Confirmer le mot de passe
        </label>
        <input id="confirm-password" type="password" autoComplete="new-password" className={inputCls} value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
      </div>
      {error ? <p className="text-[0.8rem] font-semibold text-red-600">{error}</p> : null}
      <button type="submit" disabled={loading || !password || !confirm} className={mainBtn}>
        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        🔑 Enregistrer le nouveau mot de passe
      </button>
    </form>
  );
}
