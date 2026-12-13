"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { AdminPage, Btn, Field, Section, TextInput } from "@/common/components/admin/kit";
import { useMutationApi } from "@/hooks/useApi";
import { useAuthStore } from "@/store/useAuthStore";
import { toastMessage } from "@/utils/helper";

/** Même règle que l'API (/api/auth/password) : 12 caractères minimum, comme nadirbeauty. */
const MIN_LENGTH = 12;

export default function AdminPasswordPage() {
  const email = useAuthStore((s) => s.user?.email);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);

  const { mutate: change, isPending } = useMutationApi<{ ok: boolean }, { currentPassword: string; newPassword: string }>(
    "/auth/password",
    "POST",
    {
      onSuccess: () => {
        setCurrent("");
        setNext("");
        setConfirm("");
        setError(null);
        toastMessage("Mot de passe modifié. Les autres appareils ont été déconnectés.", "success");
      },
    },
  );

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (next.length < MIN_LENGTH) return setError(`Au moins ${MIN_LENGTH} caractères.`);
    if (next !== confirm) return setError("Les deux nouveaux mots de passe ne correspondent pas.");
    setError(null);
    change({ currentPassword: current, newPassword: next });
  }

  return (
    <AdminPage title="Mot de passe" subtitle={email ? `Compte ${email}` : "Accès à l'espace boutique"} back="/admin/dashboard" width="narrow">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Section title="Changer mon mot de passe">
          <div className="flex flex-col gap-4">
            <Field label="Mot de passe actuel">
              <TextInput type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
            </Field>
            <Field label="Nouveau mot de passe" hint={`${MIN_LENGTH} caractères minimum. Une phrase de plusieurs mots est idéale.`}>
              <TextInput type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required />
            </Field>
            <Field label="Confirmer le nouveau mot de passe" error={error}>
              <TextInput type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
            </Field>
            <p className="text-[0.84rem] text-[#78716C]">
              Après le changement, tous les autres appareils connectés à l&apos;admin seront déconnectés.
            </p>
            <Btn type="submit" variant="primary" loading={isPending} disabled={!current || !next || !confirm}>
              <KeyRound />
              Enregistrer le nouveau mot de passe
            </Btn>
          </div>
        </Section>
      </form>
    </AdminPage>
  );
}
