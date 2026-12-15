"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CreditCard, Plus, Trash2 } from "lucide-react";
import { useFetchOne, useMutationApi } from "@/hooks/useApi";
import { toastMessage } from "@/utils/helper";
import { AdminPage, Badge, Btn, Field, Loading, SaveBar, Section, Segmented, SwitchRow, TextInput, money } from "@/common/components/admin/kit";
import { BRAND } from "@/config/brand";
import ImageUploader from "@/common/components/admin/ImageUploader";
import { XOF_PER_EUR } from "@/lib/currency";
import { formatWeight } from "@/lib/shipping";
import type { DeliveryMode, DeliveryZone } from "@/lib/delivery";

type Settings = {
  expressPerKg: number;
  fretPerKg: number;
  expressDelay: string;
  fretDelay: string;
  defaultWeightKg: number;
  usdRate: number;
  madRate: number;
  deliveryMode: DeliveryMode;
  deliveryZones: DeliveryZone[];
  waveUrl: string | null;
  orangeMoneyUrl: string | null;
  orangeMoneyNumber: string | null;
  orangeMoneyAlias: string | null;
  orangeMoneyQr: string | null;
  paypalFeePercent: number;
  paypalFeeFixed: number;
  cashOnDelivery: boolean;
  paypalEnabled: boolean;
  paypalLive: boolean;
  stripeEnabled: boolean;
  stripeLive: boolean;
};

type ZoneDraft = { id?: string; name: string; price: string; delay: string };
type Draft = {
  waveUrl: string;
  orangeMoneyUrl: string;
  orangeMoneyNumber: string;
  orangeMoneyAlias: string;
  orangeMoneyQr: string;
  paypalFeePercent: string;
  paypalFeeFixed: string;
  cashOnDelivery: boolean;
  deliveryMode: DeliveryMode;
  zones: ZoneDraft[];
  expressPerKg: string;
  fretPerKg: string;
  expressDelay: string;
  fretDelay: string;
  defaultWeightG: string;
  usdRate: string;
  madRate: string;
};

const KEY = "shop-settings";
const num = (v: string) => Number(v.replace(/\s/g, "").replace(",", "."));
const digits = (v: string) => v.replace(/[^\d]/g, "");

function toDraft(s: Settings): Draft {
  return {
    waveUrl: s.waveUrl ?? "",
    orangeMoneyUrl: s.orangeMoneyUrl ?? "",
    orangeMoneyNumber: s.orangeMoneyNumber ?? "",
    orangeMoneyAlias: s.orangeMoneyAlias ?? "",
    orangeMoneyQr: s.orangeMoneyQr ?? "",
    paypalFeePercent: String(s.paypalFeePercent ?? 0),
    paypalFeeFixed: String(s.paypalFeeFixed ?? 0),
    cashOnDelivery: s.cashOnDelivery ?? true,
    deliveryMode: s.deliveryMode,
    zones: s.deliveryZones.map((z) => ({ id: z.id, name: z.name, price: String(z.price), delay: z.delay })),
    expressPerKg: String(s.expressPerKg),
    fretPerKg: String(s.fretPerKg),
    expressDelay: s.expressDelay,
    fretDelay: s.fretDelay,
    defaultWeightG: String(Math.round(s.defaultWeightKg * 1000)),
    usdRate: String(s.usdRate),
    madRate: String(s.madRate),
  };
}

/** Admin → Réglages : moyens de paiement, livraison, devises. */
export default function AdminReglages() {
  const { data, isLoading } = useFetchOne<Settings>(KEY, "/settings");
  return (
    <AdminPage title="Réglages" subtitle="Paiements, livraison et devises de la boutique" width="narrow">
      {isLoading || !data ? <Loading /> : <SettingsForm key={JSON.stringify(data)} settings={data} />}
    </AdminPage>
  );
}

function SettingsForm({ settings }: { settings: Settings }) {
  const queryClient = useQueryClient();
  const initial = toDraft(settings);
  const [draft, setDraft] = useState<Draft>(initial);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const setZone = (i: number, patch: Partial<ZoneDraft>) => set({ zones: draft.zones.map((z, j) => (j === i ? { ...z, ...patch } : z)) });

  const { mutate, isPending } = useMutationApi<Settings, Record<string, unknown>>("/settings", "PATCH", {
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [KEY] });
      queryClient.invalidateQueries({ queryKey: ["storefront-settings"] });
      toastMessage("Réglages enregistrés", "success");
    },
    onError: (error) => {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toastMessage(message ?? "Valeurs invalides", "error");
    },
  });

  const save = () => {
    const zones = draft.zones.filter((z) => z.name.trim()).map((z) => ({ id: z.id, name: z.name.trim(), price: Math.round(num(z.price) || 0), delay: z.delay.trim() }));
    if (zones.length === 0) {
      toastMessage("Ajoutez au moins une option de livraison", "error");
      return;
    }
    for (const url of [draft.waveUrl, draft.orangeMoneyUrl]) {
      if (url.trim() && !/^https:\/\/\S+$/.test(url.trim())) {
        toastMessage("Les liens de paiement doivent commencer par https://", "error");
        return;
      }
    }
    const body: Record<string, unknown> = {
      waveUrl: draft.waveUrl.trim(),
      orangeMoneyUrl: draft.orangeMoneyUrl.trim(),
      orangeMoneyNumber: draft.orangeMoneyNumber.trim(),
      orangeMoneyAlias: draft.orangeMoneyAlias.trim(),
      orangeMoneyQr: draft.orangeMoneyQr.trim(),
      paypalFeePercent: Math.max(0, num(draft.paypalFeePercent) || 0),
      paypalFeeFixed: Math.max(0, Math.round(num(draft.paypalFeeFixed) || 0)),
      cashOnDelivery: draft.cashOnDelivery,
      deliveryMode: draft.deliveryMode,
      deliveryZones: zones,
    };
    if (BRAND.modules.importLogistics) {
      Object.assign(body, {
        expressPerKg: Math.round(num(draft.expressPerKg) || 0),
        fretPerKg: Math.round(num(draft.fretPerKg) || 0),
        expressDelay: draft.expressDelay.trim() || "—",
        fretDelay: draft.fretDelay.trim() || "—",
        defaultWeightKg: Math.max(1, num(draft.defaultWeightG) || 0) / 1000,
      });
    }
    if (BRAND.modules.currencySwitcher && num(draft.madRate) > 0) body.madRate = num(draft.madRate);
    mutate(body);
  };

  const modes: { value: DeliveryMode; label: string }[] = [
    { value: "zones", label: "Prix par zone" },
    { value: "courier", label: "Avec un livreur" },
    { value: "whatsapp", label: "Sur WhatsApp" },
    ...(BRAND.modules.importLogistics ? [{ value: "per_kg" as const, label: "Au kilo" }] : []),
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* ── Paiements ── */}
      <Section title="Paiements">
        <div className="flex flex-col gap-5">
          <p className="text-[0.86rem] text-[#57534E]">
            Chaque moyen n&apos;est proposé au client que s&apos;il est renseigné. Le client paie dans son app, envoie la capture du reçu, et vous validez la commande.
          </p>

          <div className="flex flex-col gap-3 rounded-xl border border-[#E7E5E4] p-4">
            <p className="flex items-center gap-2 font-bold">
              Wave {draft.waveUrl.trim() ? <Badge tone="green">Actif</Badge> : <Badge tone="gray">Non configuré</Badge>}
            </p>
            <Field label="Lien de paiement marchand" hint="Wave Business → Recevoir un paiement → lien (https://pay.wave.com/m/…). Le montant est pré-rempli automatiquement.">
              <TextInput value={draft.waveUrl} onChange={(e) => set({ waveUrl: e.target.value })} placeholder="https://pay.wave.com/m/…" inputMode="url" />
            </Field>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-[#E7E5E4] p-4">
            <p className="flex items-center gap-2 font-bold">
              Orange Money{" "}
              {draft.orangeMoneyUrl.trim() || draft.orangeMoneyNumber.trim() || draft.orangeMoneyAlias.trim() || draft.orangeMoneyQr.trim() ? <Badge tone="green">Actif</Badge> : <Badge tone="gray">Non configuré</Badge>}
            </p>
            <Field label="Numéro Orange Money" hint="Affiché au client avec un bouton « Copier » : il paie ce numéro depuis Orange Money / Max it.">
              <TextInput value={draft.orangeMoneyNumber} onChange={(e) => set({ orangeMoneyNumber: e.target.value })} placeholder="77 000 00 00" maxLength={40} />
            </Field>
            <Field label="Alias PI-SPI (facultatif)" hint="Max it → Orange Money → Mon QR code / alias. Affiché avec un bouton « Copier » ; le client paie depuis Max it ou une autre app reliée à PI-SPI.">
              <TextInput value={draft.orangeMoneyAlias} onChange={(e) => set({ orangeMoneyAlias: e.target.value })} placeholder="5ec5d374-…" maxLength={80} />
            </Field>
            <Field label="QR code PI-SPI (facultatif)" hint="Capture du QR code de Max it. Le client peut l'afficher pour le scanner.">
              <ImageUploader value={draft.orangeMoneyQr ? [draft.orangeMoneyQr] : []} onChange={(urls) => set({ orangeMoneyQr: urls[0] ?? "" })} />
            </Field>
            <Field label="Lien de paiement (facultatif)" hint="Lien marchand Orange Money / Max it, s'il existe : ouvre directement l'app.">
              <TextInput value={draft.orangeMoneyUrl} onChange={(e) => set({ orangeMoneyUrl: e.target.value })} placeholder="https://…" inputMode="url" />
            </Field>
          </div>

          <div className="rounded-xl border border-[#E7E5E4] p-4">
            <p className="flex flex-wrap items-center gap-2 font-bold">
              PayPal{" "}
              {settings.paypalEnabled ? (
                settings.paypalLive ? <Badge tone="green">Actif</Badge> : <Badge tone="amber">Mode test</Badge>
              ) : (
                <Badge tone="gray">Non configuré</Badge>
              )}
            </p>
            <p className="mt-1 text-[0.82rem] text-[#78716C]">
              Le client paie avec son compte PayPal, en euros au taux fixe (1 € = 655,957 FCFA). Les clés se mettent dans le fichier .env du serveur (PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_ENV=live).
            </p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Field label="Frais PayPal (%)" hint="Ajoutés au total quand le client paie par PayPal. 0 = sans frais.">
                <TextInput value={draft.paypalFeePercent} onChange={(e) => set({ paypalFeePercent: e.target.value.replace(/[^\d.,]/g, "") })} inputMode="decimal" placeholder="0" />
              </Field>
              <Field label="Frais fixes (FCFA)">
                <TextInput value={draft.paypalFeeFixed} onChange={(e) => set({ paypalFeeFixed: digits(e.target.value) })} inputMode="numeric" placeholder="0" />
              </Field>
            </div>
          </div>

          <div className="rounded-xl border border-[#E7E5E4] px-4 py-2">
            <SwitchRow
              label="Paiement à la livraison"
              hint="Le client paie au livreur (espèces ou mobile money). Marquez la commande payée une fois l'argent reçu."
              checked={draft.cashOnDelivery}
              onChange={(cashOnDelivery) => set({ cashOnDelivery })}
            />
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-[#E7E5E4] p-4">
            <CreditCard className="mt-0.5 h-5 w-5 shrink-0 text-[#57534E]" />
            <div className="flex-1">
              <p className="flex flex-wrap items-center gap-2 font-bold">
                Carte bancaire (Stripe){" "}
                {settings.stripeEnabled ? (
                  settings.stripeLive ? <Badge tone="green">Actif</Badge> : <Badge tone="amber">Mode test</Badge>
                ) : (
                  <Badge tone="gray">Non configuré</Badge>
                )}
              </p>
              <p className="mt-1 text-[0.82rem] text-[#78716C]">
                Se branche avec les clés Stripe du client dans le fichier .env du serveur (STRIPE_SECRET_KEY, STRIPE_PUBLISHABLE_KEY, STRIPE_WEBHOOK_SECRET).
              </p>
            </div>
          </div>
        </div>
      </Section>

      {/* ── Livraison ── */}
      <Section title="Livraison">
        <div className="flex flex-col gap-4">
          <Segmented options={modes} value={draft.deliveryMode} onChange={(deliveryMode) => set({ deliveryMode })} />
          <p className="text-[0.84rem] text-[#57534E]">
            {draft.deliveryMode === "zones"
              ? "Le client choisit sa zone ; le prix est ajouté à la commande et payé en ligne."
              : draft.deliveryMode === "courier"
                ? "La boutique ne gère pas le prix de la livraison. Le client choisit : « J'envoie mon livreur » (il le fait récupérer la commande, sans adresse) , « La boutique m'envoie un livreur » (prix à voir directement avec le livreur) ou, pour l'étranger, « Envoi par GP » (prix du transport vu avec le GP). Aucun prix affiché, le site n'encaisse que les produits."
              : draft.deliveryMode === "whatsapp"
                ? "Le client choisit une option, sans prix. Les frais se fixent ensuite avec lui sur WhatsApp ; le site n'encaisse que les produits."
                : "Transport au poids (Express / Fret), calculé selon le poids des produits et payé avec la commande."}
          </p>

          {draft.deliveryMode !== "per_kg" && draft.deliveryMode !== "courier" ? (
            <div className="flex flex-col gap-2">
              {draft.zones.map((zone, i) => (
                <div key={i} className="grid grid-cols-[1fr_auto] gap-2 rounded-xl border border-[#E7E5E4] p-3 sm:grid-cols-[1.3fr_0.8fr_1.2fr_auto]">
                  <TextInput value={zone.name} onChange={(e) => setZone(i, { name: e.target.value })} placeholder="Ex. Dakar" maxLength={60} aria-label="Nom" />
                  <button
                    type="button"
                    onClick={() => set({ zones: draft.zones.filter((_, j) => j !== i) })}
                    className="grid h-11 w-11 place-items-center rounded-xl text-[#B91C1C] hover:bg-red-50 sm:order-last"
                    aria-label="Supprimer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  {draft.deliveryMode === "zones" ? (
                    <TextInput inputMode="numeric" value={zone.price} onChange={(e) => setZone(i, { price: digits(e.target.value) })} placeholder="Prix FCFA" aria-label="Prix" />
                  ) : null}
                  <TextInput
                    value={zone.delay}
                    onChange={(e) => setZone(i, { delay: e.target.value })}
                    placeholder="Délai (ex. 24 à 48 h)"
                    maxLength={60}
                    aria-label="Délai"
                    className={draft.deliveryMode === "zones" ? "" : "col-span-1 sm:col-span-2"}
                  />
                </div>
              ))}
              <Btn onClick={() => set({ zones: [...draft.zones, { name: "", price: "0", delay: "" }] })}>
                <Plus />
                Ajouter une {draft.deliveryMode === "zones" ? "zone" : "option"}
              </Btn>
              {draft.deliveryMode === "zones" ? (
                <p className="text-[0.78rem] text-[#78716C]">Prix à 0 : livraison offerte dans cette zone.</p>
              ) : null}
            </div>
          ) : draft.deliveryMode === "courier" ? null : (
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  ["Express", "expressPerKg", "expressDelay"],
                  ["Fret", "fretPerKg", "fretDelay"],
                ] as const
              ).map(([title, rate, delay]) => (
                <div key={title} className="flex flex-col gap-3 rounded-xl border border-[#E7E5E4] p-4">
                  <p className="font-bold">{title}</p>
                  <Field label="Prix du kilo (FCFA)" hint={`Ex. 2 kg → ${money(Math.round(2 * (num(draft[rate]) || 0)))}`}>
                    <TextInput inputMode="numeric" value={draft[rate]} onChange={(e) => set({ [rate]: digits(e.target.value) })} />
                  </Field>
                  <Field label="Délai affiché au client">
                    <TextInput value={draft[delay]} maxLength={60} onChange={(e) => set({ [delay]: e.target.value })} />
                  </Field>
                </div>
              ))}
              <Field label="Poids par défaut (grammes)" hint={`Pour un produit sans poids renseigné (${formatWeight(num(draft.defaultWeightG) / 1000)}).`}>
                <TextInput inputMode="numeric" value={draft.defaultWeightG} onChange={(e) => set({ defaultWeightG: digits(e.target.value) })} />
              </Field>
            </div>
          )}
        </div>
      </Section>

      {BRAND.modules.currencySwitcher ? (
        <Section title="Devises (affichage)">
          <Field
            label="Taux du dirham : FCFA pour 1 DH"
            hint={`Devises proposées : FCFA, euro et dirham (Maroc). Le dirham s'affiche d'office aux visiteurs du Maroc. L'euro est à parité fixe (1 € = ${XOF_PER_EUR} FCFA). Prix en DH et en € : saisis sur chaque produit, sinon calculés (arrondis). En DH ou en €, la commande est payée dans cette devise par PayPal ou à la livraison ; Wave et Orange Money restent en FCFA.`}
          >
            <TextInput inputMode="decimal" value={draft.madRate} onChange={(e) => set({ madRate: e.target.value.replace(/[^\d.,]/g, "") })} />
          </Field>
        </Section>
      ) : null}

      <SaveBar visible={dirty} saving={isPending} onDiscard={() => setDraft(initial)} onSave={save} />
    </div>
  );
}
