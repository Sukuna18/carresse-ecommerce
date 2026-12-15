"use client";

import PhoneInput from "@/common/components/shop/PhoneInput";
import { formatPhone, isValidPhone } from "@/lib/phone";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "nextjs-toploader/app";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Trash2, UserRound } from "lucide-react";
import { useFetch, useMutationApi } from "@/hooks/useApi";
import { toastMessage } from "@/utils/helper";
import { useStorefrontSettings } from "@/common/components/shop/CurrencySwitcher";
import { COURIER_GP, deliveryChargedOnline, deliveryNeedsAddress, deliveryOptions } from "@/lib/delivery";
import { PAYMENT_LABELS, type PaymentMethod } from "@/lib/payments";
import { paymentFeeFor } from "@/lib/payment-fees";
import { orderLabel } from "@/lib/order-label";
import {
  AdminPage,
  Btn,
  Empty,
  Field,
  MobileActionBar,
  Panel,
  SearchField,
  Section,
  Select,
  Stepper,
  SwitchRow,
  TextArea,
  TextInput,
  Thumb,
  TwoColumns,
  money,
  INPUT_CLASS,
} from "@/common/components/admin/kit";

type ProductOption = { id: number; name: string; values: { id: number; value: string }[] };
type Product = { id: number; name: string; image: string; price: number | string; disabled: boolean; options: ProductOption[] };
type Line = { key: string; product: Product; quantity: number; selectedOptions: Record<string, string> };
type KnownCustomer = { prenom: string; nom: string; telephone: string; email: string; adresse: string; quartier: string | null; ville: string };

const EMPTY_CUSTOMER = { prenom: "", nom: "", telephone: "", email: "", adresse: "", quartier: "", ville: "Dakar", country: "Sénégal", notes: "" };

/** Petite attente avant d'interroger le serveur pendant la frappe. */
function useDebounced(value: string, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value.trim()), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/** Choix d'un produit, de ses options et de la quantité. */
function AddProductPanel({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (line: Omit<Line, "key">) => void }) {
  const [search, setSearch] = useState("");
  const query = useDebounced(search);
  const { data, isFetching } = useFetch<Product>(
    "admin-new-order-products",
    `/products?disabled=false&limit=30${query ? `&search=${encodeURIComponent(query)}` : ""}`,
    open,
  );
  const [picked, setPicked] = useState<Product | null>(null);
  const [options, setOptions] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState(1);

  const close = () => {
    setPicked(null);
    setOptions({});
    setQuantity(1);
    onClose();
  };
  const missing = picked?.options.find((option) => option.values.length > 0 && !options[option.name]);

  return (
    <Panel
      open={open}
      onClose={close}
      title={picked ? picked.name : "Ajouter un article"}
      footer={
        picked ? (
          <>
            <Btn block onClick={() => setPicked(null)}>
              Retour
            </Btn>
            <Btn
              block
              variant="primary"
              disabled={Boolean(missing)}
              onClick={() => {
                onAdd({ product: picked, quantity, selectedOptions: options });
                close();
              }}
            >
              Ajouter · {money(Number(picked.price) * quantity)}
            </Btn>
          </>
        ) : undefined
      }
    >
      {picked ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <Thumb src={picked.image} />
            <p className="text-[0.95rem] font-bold">{money(picked.price)}</p>
          </div>
          {picked.options
            .filter((option) => option.values.length > 0)
            .map((option) => (
              <Field key={option.id} label={option.name}>
                <Select value={options[option.name] ?? ""} onChange={(event) => setOptions({ ...options, [option.name]: event.target.value })}>
                  <option value="">Choisir…</option>
                  {option.values.map((value) => (
                    <option key={value.id} value={value.value}>
                      {value.value}
                    </option>
                  ))}
                </Select>
              </Field>
            ))}
          <Field label="Quantité">
            <Stepper value={quantity} min={1} onChange={(value) => setQuantity(Math.min(99, value))} />
          </Field>
          {missing ? <p className="text-[0.8rem] text-[#92400E]">Choisis « {missing.name} ».</p> : null}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <SearchField value={search} onChange={setSearch} placeholder="Rechercher un produit" />
          {isFetching && !data ? <p className="text-[0.86rem] text-[#78716C]">Chargement…</p> : null}
          {data && data.results.length === 0 ? <p className="text-[0.86rem] text-[#78716C]">Aucun produit trouvé.</p> : null}
          <ul className="flex flex-col divide-y divide-[#F1ECE8]">
            {(data?.results ?? []).map((product) => (
              <li key={product.id}>
                <button
                  type="button"
                  onClick={() => {
                    setPicked(product);
                    setOptions({});
                    setQuantity(1);
                  }}
                  className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-[#FBF9F8]"
                >
                  <Thumb src={product.image} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.92rem] font-bold">{product.name}</span>
                    <span className="block text-[0.82rem] text-[#78716C]">{money(product.price)}</span>
                  </span>
                  <Plus className="h-5 w-5 shrink-0 text-[#78716C]" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}

/**
 * « Nouvelle commande » saisie par l'admin, pour un client au téléphone ou en boutique.
 * Les prix viennent de la base ; livraison et frais de paiement suivent les réglages de la boutique, comme au checkout.
 */
export default function NouvelleCommande() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [customer, setCustomer] = useState(EMPTY_CUSTOMER);
  const [lookup, setLookup] = useState("");
  const lookupQuery = useDebounced(lookup);
  const { data: known } = useFetch<KnownCustomer>("admin-order-customers", `/orders/customers?q=${encodeURIComponent(lookupQuery)}`, lookupQuery.length >= 2);
  const [lines, setLines] = useState<Line[]>([]);
  const [adding, setAdding] = useState(false);
  const settings = useStorefrontSettings();
  const options = useMemo(() => (settings ? deliveryOptions(settings) : []), [settings]);
  const [livraisonChoice, setLivraison] = useState("");
  const livraison = livraisonChoice || options[0]?.id || "";
  const option = options.find((o) => o.id === livraison);
  // Moyens configurés ; déjà payée (argent reçu en boutique…) : les quatre.
  const ALL_METHODS: PaymentMethod[] = ["wave", "orange_money", "card", "paypal", "cash"];
  const [paiementChoice, setPaiement] = useState<PaymentMethod | "">("");
  const [paid, setPaid] = useState(false);
  const [discount, setDiscount] = useState("");

  const subtotal = useMemo(() => lines.reduce((sum, line) => sum + Number(line.product.price) * line.quantity, 0), [lines]);
  const discountValue = Math.min(Number(discount) || 0, subtotal);
  const methods = paid ? ALL_METHODS : (settings?.paymentMethods ?? []);
  const paiement: PaymentMethod | "" = paiementChoice && methods.includes(paiementChoice) ? paiementChoice : (methods[0] ?? "");
  // Livraison : prix fixe de la zone ; au kilo, calculée par le serveur à la création ; sur WhatsApp, hors total.
  const charged = settings ? deliveryChargedOnline(settings.deliveryMode) : false;
  const shipping = charged && option?.price != null ? option.price : 0;
  const perKg = charged && option?.perKg != null;
  // Le client envoie son propre livreur : pas d'adresse de livraison à saisir.
  const needsAddress = settings ? deliveryNeedsAddress(settings.deliveryMode, livraison) : true;
  // Envoi par GP (international) : le pays de livraison est demandé.
  const viaGp = settings?.deliveryMode === "courier" && livraison === COURIER_GP.id;
  // Frais PayPal seulement si le client paiera en ligne par PayPal.
  const fee =
    !paid && paiement && settings
      ? paymentFeeFor({ paypalFeePercent: settings.paypalFeePercent ?? 0, paypalFeeFixed: settings.paypalFeeFixed ?? 0 }, paiement, subtotal - discountValue + shipping)
      : 0;
  const total = subtotal - discountValue + shipping + fee;
  const ready =
    customer.prenom.trim() &&
    isValidPhone(customer.telephone) &&
    (!needsAddress || (customer.adresse.trim() && customer.ville.trim())) &&
    (!viaGp || customer.country.trim()) &&
    lines.length > 0 &&
    livraison &&
    paiement;

  const { mutate: create, isPending: saving } = useMutationApi<{ order: { id: number; reference: string; number?: number | null } }, Record<string, unknown>>(
    "/orders/new",
    "POST",
    {
      onSuccess: (result) => {
        for (const key of ["admin-orders", "admin-dashboard", "logistics"]) queryClient.invalidateQueries({ queryKey: [key] });
        toastMessage(`Commande ${orderLabel(result.order)} créée`, "success");
        router.push(`/admin/commandes/${result.order.id}`);
      },
      onError: (error) => {
        const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
        toastMessage(message ?? "Création impossible", "error");
      },
    },
  );

  function submit() {
    if (!ready) {
      toastMessage(
        lines.length === 0 ? "Ajoute au moins un article" : !livraison || !paiement ? "Choisis la livraison et le paiement" : viaGp ? "Prénom, téléphone, adresse, ville et pays sont obligatoires" : "Prénom, téléphone, adresse et ville sont obligatoires",
        "error",
      );
      return;
    }
    create({
      ...customer,
      country: viaGp ? customer.country : "Sénégal",
      livraison,
      paiement,
      paid,
      discount: discountValue,
      items: lines.map((line) => ({ productId: line.product.id, quantity: line.quantity, selectedOptions: line.selectedOptions })),
    });
  }

  const set = (field: keyof typeof EMPTY_CUSTOMER) => (event: { target: { value: string } }) => setCustomer({ ...customer, [field]: event.target.value });
  const saveButton = (block?: boolean) => (
    <Btn variant="primary" block={block} loading={saving} onClick={submit}>
      Créer la commande · {money(total)}
    </Btn>
  );

  return (
    <AdminPage title="Nouvelle commande" subtitle="Client au téléphone ou en boutique" back="/admin/commandes">
      <TwoColumns
        main={
          <>
            <Section title="Client">
              <div className="flex flex-col gap-3">
                <SearchField value={lookup} onChange={setLookup} placeholder="Client déjà venu ? Nom, téléphone, e-mail" />
                {lookupQuery.length >= 2 && known?.results.length ? (
                  <ul className="flex flex-col gap-1 rounded-xl border border-[#ECE7E3] p-1">
                    {known.results.map((entry) => (
                      <li key={`${entry.telephone}-${entry.email}`}>
                        <button
                          type="button"
                          onClick={() => {
                            setCustomer({ ...customer, ...entry, quartier: entry.quartier ?? "" });
                            setLookup("");
                          }}
                          className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-[#F6F4F2]"
                        >
                          <UserRound className="h-5 w-5 shrink-0 text-[#78716C]" />
                          <span className="min-w-0">
                            <span className="block truncate text-[0.9rem] font-bold">
                              {entry.prenom} {entry.nom}
                            </span>
                            <span className="block truncate text-[0.8rem] text-[#78716C]">
                              {formatPhone(entry.telephone)} · {entry.ville}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Prénom *">
                    <TextInput value={customer.prenom} onChange={set("prenom")} autoComplete="off" />
                  </Field>
                  <Field label="Nom">
                    <TextInput value={customer.nom} onChange={set("nom")} autoComplete="off" />
                  </Field>
                </div>
                <Field label="Téléphone *">
                  <PhoneInput className={INPUT_CLASS} value={customer.telephone} onChange={(v) => setCustomer((c) => ({ ...c, telephone: v }))} autoComplete="off" />
                </Field>
                <Field label="E-mail" hint="Facultatif : pour lui envoyer le suivi et la facture.">
                  <TextInput inputMode="email" value={customer.email} onChange={set("email")} autoComplete="off" />
                </Field>
                <Field label="Adresse *">
                  <TextInput value={customer.adresse} onChange={set("adresse")} autoComplete="off" />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Quartier">
                    <TextInput value={customer.quartier} onChange={set("quartier")} autoComplete="off" />
                  </Field>
                  <Field label="Ville *">
                    <TextInput value={customer.ville} onChange={set("ville")} autoComplete="off" />
                  </Field>
                </div>
                {viaGp ? (
                  <Field label="Pays *" hint="Envoi par GP : pays où le colis doit arriver.">
                    <TextInput value={customer.country} onChange={set("country")} autoComplete="off" />
                  </Field>
                ) : null}
                <Field label="Note">
                  <TextArea value={customer.notes} onChange={set("notes")} className="min-h-[70px]" />
                </Field>
              </div>
            </Section>

            <Section
              title={`Articles${lines.length ? ` · ${lines.reduce((sum, line) => sum + line.quantity, 0)}` : ""}`}
              action={
                <Btn size="sm" onClick={() => setAdding(true)}>
                  <Plus />
                  Ajouter
                </Btn>
              }
            >
              {lines.length === 0 ? (
                <Empty
                  title="Aucun article"
                  description="Ajoute les produits commandés par le client."
                  action={
                    <Btn variant="primary" onClick={() => setAdding(true)}>
                      <Search />
                      Choisir un produit
                    </Btn>
                  }
                />
              ) : (
                <ul className="divide-y divide-[#F1ECE8]">
                  {lines.map((line) => {
                    const options = Object.values(line.selectedOptions).filter(Boolean).join(" · ");
                    return (
                      <li key={line.key} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                        <Thumb src={line.product.image} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[0.94rem] font-bold">{line.product.name}</p>
                          {options ? <p className="truncate text-[0.82rem] text-[#78716C]">{options}</p> : null}
                          <p className="text-[0.82rem] text-[#78716C]">
                            {line.quantity} × {money(line.product.price)}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Retirer ${line.product.name}`}
                          onClick={() => setLines(lines.filter((entry) => entry.key !== line.key))}
                          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[#B91C1C] hover:bg-[#FEF2F2]"
                        >
                          <Trash2 className="h-[18px] w-[18px]" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Section>
          </>
        }
        side={
          <>
            <Section title="Livraison">
              <Select value={livraison} onChange={(event) => setLivraison(event.target.value)} aria-label="Option de livraison">
                {options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                    {charged && o.price != null ? ` · ${money(o.price)}` : ""}
                    {charged && o.perKg != null ? ` · ${money(o.perKg)}/kg` : ""}
                  </option>
                ))}
              </Select>
              <p className="mt-2 text-[0.78rem] text-[#78716C]">
                {settings?.deliveryMode === "courier"
                  ? "Pas de prix ni d'encaissement : le client envoie son livreur, ou vous lui en envoyez un et il règle la livraison directement avec lui."
                  : !charged
                  ? "Le prix de la livraison se fixe ensuite avec le client sur WhatsApp."
                  : perKg
                    ? "Prix au kilo, calculé à la création d'après le poids des articles."
                    : "Prix de la zone, ajouté au total."}
              </p>
            </Section>

            <Section title="Paiement">
              <div className="flex flex-col gap-3">
                <Select value={paiement} onChange={(event) => setPaiement(event.target.value as PaymentMethod)} aria-label="Moyen de paiement">
                  {methods.map((m) => (
                    <option key={m} value={m}>
                      {PAYMENT_LABELS[m] ?? m}
                    </option>
                  ))}
                </Select>
                <SwitchRow
                  label="Déjà payée"
                  hint={paid ? "Marquée payée tout de suite (facture envoyée par e-mail si possible)." : "Le client paie depuis son lien de suivi."}
                  checked={paid}
                  onChange={setPaid}
                />
                <Field label="Remise (FCFA)">
                  <TextInput inputMode="numeric" value={discount} onChange={(event) => setDiscount(event.target.value.replace(/\D/g, ""))} placeholder="0" />
                </Field>
                <dl className="flex flex-col gap-1 border-t border-[#F1ECE8] pt-3 text-[0.9rem]">
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#57534E]">Sous-total</dt>
                    <dd>{money(subtotal)}</dd>
                  </div>
                  {discountValue > 0 ? (
                    <div className="flex justify-between gap-3">
                      <dt className="text-[#57534E]">Remise</dt>
                      <dd className="text-[#047857]">−{money(discountValue)}</dd>
                    </div>
                  ) : null}
                  {shipping > 0 ? (
                    <div className="flex justify-between gap-3">
                      <dt className="text-[#57534E]">Livraison</dt>
                      <dd>{money(shipping)}</dd>
                    </div>
                  ) : null}
                  {fee > 0 ? (
                    <div className="flex justify-between gap-3">
                      <dt className="text-[#57534E]">Frais PayPal</dt>
                      <dd>{money(fee)}</dd>
                    </div>
                  ) : null}
                  <div className="mt-1 flex justify-between gap-3 text-[1.05rem] font-extrabold">
                    <dt>Total</dt>
                    <dd>{money(total)}</dd>
                  </div>
                </dl>
                <div className="hidden md:block">{saveButton(true)}</div>
              </div>
            </Section>
          </>
        }
      />
      <MobileActionBar>{saveButton(true)}</MobileActionBar>

      <AddProductPanel
        open={adding}
        onClose={() => setAdding(false)}
        onAdd={(line) => setLines((current) => [...current, { ...line, key: `${line.product.id}-${Date.now()}` }])}
      />
    </AdminPage>
  );
}
