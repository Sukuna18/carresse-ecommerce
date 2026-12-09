"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useMutationApi } from "@/hooks/useApi";
import { toastMessage } from "@/utils/helper";
import { Btn, Field, Panel, TextArea, TextInput } from "@/common/components/admin/kit";
import type { Livreur } from "./types";

type Draft = { nom: string; telephone: string; zones: string; notes: string };

const EMPTY: Draft = { nom: "", telephone: "", zones: "", notes: "" };

/** Création / modification d'un livreur (bottom sheet sur mobile, tiroir sur desktop). */
export default function LivreurPanel({
  open,
  livreur,
  onClose,
}: {
  open: boolean;
  livreur?: Livreur | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const isEdit = Boolean(livreur);
  const initial: Draft = livreur
    ? { nom: livreur.nom, telephone: livreur.telephone, zones: livreur.zones.join(", "), notes: livreur.notes ?? "" }
    : EMPTY;
  const [draft, setDraft] = useState<Draft>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>({});

  // Réinitialise le formulaire à chaque ouverture / changement de livreur.
  const openKey = `${open}-${livreur?.id ?? "new"}`;
  const [lastKey, setLastKey] = useState(openKey);
  if (lastKey !== openKey) {
    setLastKey(openKey);
    setDraft(initial);
    setErrors({});
  }

  const done = (message: string) => {
    toastMessage(message, "success");
    queryClient.invalidateQueries({ queryKey: ["logistics"] });
    queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
    onClose();
  };

  const create = useMutationApi<unknown, Draft>("/logistics/livreurs", "POST", { onSuccess: () => done("Livreur créé") });
  const update = useMutationApi<unknown, Draft>((data) => ({ url: `/logistics/livreurs/${livreur?.id}`, data }), "PATCH", {
    onSuccess: () => done("Livreur modifié"),
  });

  const submit = () => {
    const next: typeof errors = {};
    if (!draft.nom.trim()) next.nom = "Le nom est requis";
    if (!draft.telephone.trim()) next.telephone = "Le téléphone est requis";
    if (!draft.zones.trim()) next.zones = "Au moins une zone est requise";
    setErrors(next);
    if (Object.keys(next).length) return;
    if (isEdit) update.mutate(draft);
    else create.mutate(draft);
  };

  return (
    <Panel
      open={open}
      onClose={onClose}
      title={isEdit ? "Modifier le livreur" : "Nouveau livreur"}
      footer={
        <>
          <Btn block onClick={onClose}>
            Annuler
          </Btn>
          <Btn block variant="primary" loading={create.isPending || update.isPending} onClick={submit}>
            {isEdit ? "Enregistrer" : "Créer"}
          </Btn>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="Nom" error={errors.nom}>
          <TextInput value={draft.nom} onChange={(e) => setDraft({ ...draft, nom: e.target.value })} placeholder="Nom du livreur" />
        </Field>
        <Field label="Téléphone" error={errors.telephone}>
          <TextInput
            inputMode="tel"
            value={draft.telephone}
            onChange={(e) => setDraft({ ...draft, telephone: e.target.value })}
            placeholder="+221 77 000 00 00"
          />
        </Field>
        <Field label="Zones" hint="Séparées par des virgules" error={errors.zones}>
          <TextInput value={draft.zones} onChange={(e) => setDraft({ ...draft, zones: e.target.value })} placeholder="Dakar, Pikine, Thiaroye" />
        </Field>
        <Field label="Notes">
          <TextArea value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} placeholder="Notes internes…" />
        </Field>
      </div>
    </Panel>
  );
}
