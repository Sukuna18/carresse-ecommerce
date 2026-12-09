"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "nextjs-toploader/app";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Repeat, Trash2 } from "lucide-react";
import { useMutationApi } from "@/hooks/useApi";
import { toastMessage } from "@/utils/helper";
import { cn } from "@/lib/utils";
import {
  AdminPage,
  Badge,
  Btn,
  Field,
  MobileActionBar,
  Panel,
  Section,
  Segmented,
  SwitchRow,
  TextInput,
  TwoColumns,
  money,
} from "@/common/components/admin/kit";
import { PROMOS_KEY, PROMOS_URL, STATUS, describePromo, promoStatus, type PromoCode } from "./promo-shared";

type Draft = {
  code: string;
  type: "percent" | "fixed";
  value: string;
  minType: "none" | "amount";
  minOrder: string;
  limitTotal: boolean;
  maxUses: string;
  hasEnd: boolean;
  expiresAt: string;
  active: boolean;
};

const toLocalInput = (date: Date) => format(date, "yyyy-MM-dd'T'HH:mm");

function randomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 8 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
}

function draftFrom(row?: PromoCode): Draft {
  if (!row) {
    return {
      code: "",
      type: "percent",
      value: "",
      minType: "none",
      minOrder: "",
      limitTotal: false,
      maxUses: "",
      hasEnd: false,
      expiresAt: "",
      active: true,
    };
  }
  return {
    code: row.code,
    type: row.type === "fixed" ? "fixed" : "percent",
    value: String(Number(row.value)),
    minType: row.minOrder && Number(row.minOrder) > 0 ? "amount" : "none",
    minOrder: row.minOrder ? String(Number(row.minOrder)) : "",
    limitTotal: row.maxUses !== null,
    maxUses: row.maxUses ? String(row.maxUses) : "",
    hasEnd: Boolean(row.expiresAt),
    expiresAt: row.expiresAt ? toLocalInput(new Date(row.expiresAt)) : "",
    active: row.active,
  };
}

/** Garde chiffres et un séparateur décimal (virgule acceptée). */
const decimal = (value: string) => value.replace(",", ".").replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1");
const digits = (value: string) => value.replace(/\D/g, "");

function Radio<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; children?: ReactNode }[];
}) {
  return (
    <div className="flex flex-col">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <div key={option.value}>
            <button type="button" onClick={() => onChange(option.value)} aria-pressed={selected} className="flex min-h-12 w-full items-center gap-3 text-left">
              <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full border-2", selected ? "border-[#1C1917]" : "border-[#D6CCC6]")}>
                {selected ? <span className="h-3 w-3 rounded-full bg-[#1C1917]" /> : null}
              </span>
              <span className="text-[0.95rem] font-semibold text-[#1C1917]">{option.label}</span>
            </button>
            {selected && option.children ? <div className="pb-2 pl-9">{option.children}</div> : null}
          </div>
        );
      })}
    </div>
  );
}

function AmountInput({
  value,
  onChange,
  suffix,
  placeholder,
  integer,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  suffix: string;
  placeholder?: string;
  integer?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="relative">
      <TextInput
        inputMode={integer ? "numeric" : "decimal"}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => onChange(integer ? digits(event.target.value) : decimal(event.target.value))}
        className="pr-14 disabled:bg-[#F6F4F2]"
      />
      <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[0.88rem] font-semibold text-[#78716C]">{suffix}</span>
    </div>
  );
}

function Check({ label, checked, onChange, children }: { label: string; checked: boolean; onChange: (checked: boolean) => void; children?: ReactNode }) {
  return (
    <div>
      <button type="button" onClick={() => onChange(!checked)} aria-pressed={checked} className="flex min-h-12 w-full items-center gap-3 text-left">
        <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-lg border-2", checked ? "border-[#1C1917] bg-[#1C1917] text-white" : "border-[#D6CCC6] bg-white")}>
          {checked ? <span className="text-[0.8rem] font-black leading-none">✓</span> : null}
        </span>
        <span className="text-[0.95rem] font-semibold text-[#1C1917]">{label}</span>
      </button>
      {checked && children ? <div className="pb-2 pl-9">{children}</div> : null}
    </div>
  );
}

export function PromoForm({ row }: { row?: PromoCode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isNew = !row;
  const [draft, setDraft] = useState<Draft>(() => draftFrom(row));
  const [errors, setErrors] = useState<Partial<Record<"code" | "value" | "minOrder" | "maxUses" | "expiresAt", string>>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => (key in current ? { ...current, [key]: undefined } : current));
  };

  const done = (message: string) => {
    void queryClient.invalidateQueries({ queryKey: [PROMOS_KEY] });
    toastMessage(message, "success");
    router.push("/admin/promos");
  };

  const { mutate: save, isPending: saving } = useMutationApi<unknown, Record<string, unknown>>(
    (data) => ({ url: row ? `${PROMOS_URL}/${row.id}` : PROMOS_URL, data }),
    row ? "PATCH" : "POST",
    { onSuccess: () => done(row ? "Réduction enregistrée" : "Réduction créée") },
  );
  const { mutate: remove, isPending: removing } = useMutationApi<unknown, Record<string, never>>(
    () => `${PROMOS_URL}/${row?.id}`,
    "DELETE",
    { onSuccess: () => done("Réduction supprimée") },
  );

  function submit() {
    const next: typeof errors = {};
    const value = Number(draft.value);
    if (isNew && !draft.code.trim()) next.code = "Le code est requis";
    if (!value || value <= 0) next.value = "La valeur doit être positive";
    else if (draft.type === "percent" && value > 100) next.value = "Un pourcentage ne peut pas dépasser 100 %";
    if (draft.minType === "amount" && !(Number(draft.minOrder) > 0)) next.minOrder = "Indiquez un montant minimum";
    if (draft.limitTotal && !(Number(draft.maxUses) > 0)) next.maxUses = "Indiquez un nombre d'utilisations";
    if (draft.hasEnd && !draft.expiresAt) next.expiresAt = "Choisissez une date de fin";
    if (Object.values(next).some(Boolean)) return setErrors(next);

    const payload: Record<string, unknown> = {
      value,
      minOrder: draft.minType === "amount" ? Number(draft.minOrder) : null,
      maxUses: draft.limitTotal ? Number(draft.maxUses) : null,
      expiresAt: draft.hasEnd && draft.expiresAt ? new Date(draft.expiresAt).toISOString() : null,
      active: draft.active,
    };
    // Le code et le type ne sont modifiables qu'à la création (l'API ne les met pas à jour ensuite).
    if (isNew) Object.assign(payload, { code: draft.code.trim().toUpperCase(), type: draft.type });
    save(payload);
  }

  const status = row ? promoStatus({ ...row, active: draft.active }) : null;
  const details = [
    "Tous les clients",
    Number(draft.value) > 0
      ? describePromo({ type: draft.type, value: draft.value, minOrder: draft.minType === "amount" ? draft.minOrder : null })
      : "Valeur à définir",
    draft.limitTotal && draft.maxUses ? `Limité à ${draft.maxUses} utilisation${Number(draft.maxUses) > 1 ? "s" : ""}` : "Utilisations illimitées",
    draft.hasEnd && draft.expiresAt
      ? `Jusqu'au ${format(new Date(draft.expiresAt), "d MMM yyyy 'à' HH:mm", { locale: fr })}`
      : "Sans date de fin",
  ];

  return (
    <AdminPage
      title={row ? row.code : "Créer une réduction"}
      subtitle="Code promo sur la commande"
      back="/admin/promos"
      actions={
        <Btn variant="primary" loading={saving} onClick={submit} className="hidden md:inline-flex">
          Enregistrer
        </Btn>
      }
    >
      <TwoColumns
        main={
          <>
            <Section title="Code promo">
              <Field
                label="Code"
                error={errors.code}
                hint={isNew ? "Le client tape ce code au paiement." : "Le code ne peut plus être modifié. Créez-en un nouveau si besoin."}
              >
                <div className="flex gap-2">
                  <TextInput
                    value={draft.code}
                    disabled={!isNew}
                    onChange={(event) => set("code", event.target.value.toUpperCase().replace(/\s/g, ""))}
                    placeholder="BIENVENUE10"
                    className="font-mono uppercase tracking-wider disabled:bg-[#F6F4F2]"
                  />
                  {isNew ? (
                    <button
                      type="button"
                      onClick={() => set("code", randomCode())}
                      aria-label="Générer un code"
                      className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#F3EFEC] text-[#1C1917] hover:bg-[#ECE5E1]"
                    >
                      <Repeat className="h-5 w-5" />
                    </button>
                  ) : null}
                </div>
              </Field>
            </Section>

            <Section title="Valeur de la réduction">
              <div className="flex flex-col gap-3">
                {isNew ? (
                  <Segmented
                    value={draft.type}
                    onChange={(value) => set("type", value)}
                    options={[
                      { value: "percent", label: "Pourcentage" },
                      { value: "fixed", label: "Montant fixe" },
                    ]}
                  />
                ) : (
                  <p className="text-[0.84rem] text-[#78716C]">
                    Type : <strong className="text-[#1C1917]">{draft.type === "percent" ? "Pourcentage" : "Montant fixe"}</strong> (fixé à la création)
                  </p>
                )}
                <Field label="Valeur" error={errors.value}>
                  <AmountInput
                    value={draft.value}
                    onChange={(value) => set("value", value)}
                    suffix={draft.type === "fixed" ? "FCFA" : "%"}
                    placeholder={draft.type === "fixed" ? "5" : "10"}
                  />
                </Field>
              </div>
            </Section>

            <Section title="Conditions minimum">
              <Radio
                value={draft.minType}
                onChange={(value) => set("minType", value)}
                options={[
                  { value: "none", label: "Aucune condition" },
                  {
                    value: "amount",
                    label: "Montant minimum d'achat",
                    children: (
                      <Field label="Montant" error={errors.minOrder}>
                        <AmountInput value={draft.minOrder} onChange={(value) => set("minOrder", value)} suffix="FCFA" placeholder="20000" />
                      </Field>
                    ),
                  },
                ]}
              />
            </Section>

            <Section title="Utilisations">
              <Check label="Limiter le nombre total d'utilisations" checked={draft.limitTotal} onChange={(value) => set("limitTotal", value)}>
                <Field label="Nombre" error={errors.maxUses}>
                  <AmountInput value={draft.maxUses} onChange={(value) => set("maxUses", value)} suffix="fois" integer />
                </Field>
              </Check>
            </Section>

            <Section title="Dates">
              <Check label="Définir une date de fin" checked={draft.hasEnd} onChange={(value) => set("hasEnd", value)}>
                <Field label="Fin" error={errors.expiresAt}>
                  <TextInput type="datetime-local" value={draft.expiresAt} onChange={(event) => set("expiresAt", event.target.value)} />
                </Field>
              </Check>
              <p className="mt-1 text-[0.8rem] text-[#78716C]">La réduction est active dès son enregistrement.</p>
            </Section>
          </>
        }
        side={
          <>
            <Section title="Résumé">
              <p className={cn("text-[1.02rem] font-bold text-[#1C1917]", draft.code && "font-mono")}>{draft.code || "Pas encore de code"}</p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className="text-[0.84rem] text-[#78716C]">Code promo</span>
                {status ? <Badge tone={STATUS[status].tone}>{STATUS[status].label}</Badge> : null}
              </div>
              <p className="mt-4 text-[0.92rem] font-bold text-[#1C1917]">Détails</p>
              <ul className="mt-1 list-disc pl-5 text-[0.88rem] leading-relaxed text-[#44403C]">
                {details.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              {row ? (
                <p className="mt-4 text-[0.84rem] text-[#78716C]">
                  Utilisée {row.usedCount} fois{row.maxUses ? ` sur ${row.maxUses}` : ""}
                  {draft.type === "fixed" && Number(draft.value) > 0 ? ` · ${money(Number(draft.value))} par commande` : ""}
                </p>
              ) : null}
            </Section>
            <Section>
              <SwitchRow
                label="Réduction active"
                hint={draft.active ? "Elle s'applique jusqu'à sa date de fin." : "Désactivée : elle ne s'applique plus."}
                checked={draft.active}
                onChange={(value) => set("active", value)}
              />
            </Section>
            {row ? (
              <Btn onClick={() => setConfirmDelete(true)} className="text-[#B91C1C]">
                <Trash2 />
                Supprimer la réduction
              </Btn>
            ) : null}
          </>
        }
      />

      <MobileActionBar>
        <Btn block onClick={() => router.push("/admin/promos")}>
          Annuler
        </Btn>
        <Btn block variant="primary" loading={saving} onClick={submit}>
          Enregistrer
        </Btn>
      </MobileActionBar>

      <Panel
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Supprimer la réduction ?"
        footer={
          <>
            <Btn block onClick={() => setConfirmDelete(false)}>
              Retour
            </Btn>
            <Btn block className="bg-[#B91C1C] text-white hover:bg-[#991B1B]" loading={removing} onClick={() => remove({})}>
              Supprimer
            </Btn>
          </>
        }
      >
        <p className="text-[0.95rem] text-[#57534E]">
          Le code ne fonctionnera plus pour les nouvelles commandes. Les commandes déjà passées gardent leur réduction. Pour la mettre en pause,
          désactivez-la plutôt.
        </p>
      </Panel>
    </AdminPage>
  );
}
