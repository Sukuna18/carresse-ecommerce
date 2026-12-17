"use client";
import PhoneInput from "./PhoneInput";
import { INVALID_PHONE, isValidPhone } from "@/lib/phone";
import { INVALID_GP_PHONE } from "@/lib/gp";
import CardPaymentSheet from "./CardPaymentSheet";
import { CardBrands, StripeMark } from "./PaymentLogos";
import { PayPalMark, goToPayPal, paypalEuros } from "./PayPalPayment";
import { paymentFeeFor } from "@/lib/payment-fees";
import { useStorefrontSettings } from "./CurrencySwitcher";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useCartStore } from "@/store/useCartStore";
import { useMutationApi } from "@/hooks/useApi";
import { toastMessage } from "@/utils/helper";
import { useCustomerStore } from "@/store/useCustomerStore";
import { ContentLoader } from "@/common/components/ui/content-loader";
import { rememberOrder } from "@/lib/my-orders";
import { clearDraftKey, draftKey, saveCheckoutDraft, takePrefill } from "@/lib/checkout-draft";
import CheckoutStepper, { type Step } from "./CheckoutStepper";
import CheckoutSummary from "./CheckoutSummary";
import { Banknote } from "lucide-react";
import CheckoutConfirmation from "./CheckoutConfirmation";
import { useQuery } from "@tanstack/react-query";
import myAxios from "@/lib/axios/myAxios";
import { formatWeight } from "@/lib/shipping";
import { COURIER_GP, GP_MODE_LABELS, GP_MODES, type GpMode, deliveryChargedOnline, deliveryNeedsAddress, deliveryOptions, deliveryPriceNote } from "@/lib/delivery";
import { PAYMENT_LABELS, methodsForCurrency, isManualMethod, type PaymentMethod } from "@/lib/payments";
import { useShopPrices } from "@/store/useCurrencyStore";
import { roundAmount, xofRateFor, CURRENCY_SHORT } from "@/lib/currency";
import ManualPayment, { MethodLogo, clearManualPending, readManualPending, saveManualPending, type ManualPending } from "./ManualPayment";
import { useSampleName } from "@/lib/sample-name";

/**
 * Après la fenêtre de paiement par carte : la page était bloquée (pas de défilement)
 * pendant qu'elle était ouverte, on remonte en haut de la confirmation une fois fermée.
 */
function scrollTopAfterSheet() {
  requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "instant" })));
}

export default function CheckoutContent() {
  // Exemple de prénom / nom dans les champs vides, tiré au hasard.
  const sample = useSampleName();
  const items = useCartStore((s) => s.items);
  const cartHydrated = useCartStore((s) => s.hydrated);
  // Prix dans la devise du client (prix DH / € saisis par la boutique, sinon convertis) : la commande
  // est passée et payée dans cette devise ; le serveur refait le même calcul.
  const shop = useShopPrices();
  const currency = shop.currency;
  const subtotal = shop.subtotal(items);
  const clearCart = useCartStore((s) => s.clearCart);

  const customer = useCustomerStore((s) => s.customer);
  const hydrated = useCustomerStore((s) => s.hydrated);
  const hydrate = useCustomerStore((s) => s.hydrate);

  const [step, setStep] = useState<Step>("info");
  const stepsTop = useRef<HTMLDivElement>(null);
  const firstStep = useRef(true);

  // À chaque changement d'étape, on remonte en haut du formulaire (indicateur d'étapes) :
  // sinon, sur mobile, on reste en bas de la page et on tombe sur le récapitulatif.
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    if (step === "confirmation") {
      // Instantané : la page raccourcit d'un coup, un défilement animé s'arrêtait en route.
      window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    const el = stepsTop.current;
    if (!el) return;
    const headerOffset = 140; // en-tête fixe de la boutique
    window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - headerOffset), behavior: "smooth" });
  }, [step]);
  const [form, setForm] = useState({
    prenom: "", nom: "", email: "", telephone: "",
    adresse: "", quartier: "", ville: "Dakar", country: "Sénégal", notes: "",
    livraison: "", paiement: "",
    // Envoi par GP : « J'ai déjà mon GP » (son numéro) ou « Trouvez-moi un GP ».
    gpMode: "own" as GpMode, gpPhone: "", gpName: "",
  });

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  // Pré-remplit les champs depuis le profil client (modifiables ensuite)
  useEffect(() => {
    if (!customer) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- pré-remplissage unique depuis le profil
    setForm((f) => ({
      ...f,
      prenom: f.prenom || customer.prenom,
      nom: f.nom || customer.nom,
      email: f.email || customer.email,
      telephone: f.telephone || customer.telephone,
      adresse: f.adresse || customer.adresse || "",
      quartier: f.quartier || customer.quartier || "",
      ville: f.ville || customer.ville || "Dakar",
    }));
  }, [customer]);
  const [promoCode, setPromoCode] = useState("");
  const [promoData, setPromoData] = useState<{ id: number; discount: number; code: string; currency?: string } | null>(null);
  const [orderRef, setOrderRef] = useState<string | null>(null);
  const [orderNumber, setOrderNumber] = useState<number | null>(null);
  const [orderToken, setOrderToken] = useState<string | null>(null);
  // Paiement par carte en cours (fenêtre Stripe) et son issue.
  const [cardSheet, setCardSheet] = useState<{ reference: string; number?: number | null; token: string | null; total: number } | null>(null);
  const [cardOutcome, setCardOutcome] = useState<"paid" | "pending" | null>(null);
  const [placedPrenom, setPlacedPrenom] = useState("");
  // Paiement mobile money (Wave / Orange Money) en cours (fenêtre ouverte) et son issue.
  const [manual, setManual] = useState<Omit<ManualPending, "savedAt"> | null>(null);
  const [manualOutcome, setManualOutcome] = useState<"sent" | "later" | null>(null);
  const [placedMethod, setPlacedMethod] = useState<string | null>(null);

  // Lien de récupération d'un panier abandonné : contact pré-rempli (lu une fois).
  useEffect(() => {
    const prefill = takePrefill();
    if (!prefill) return;
    // Lu après le montage depuis le stockage du navigateur.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForm((f) => ({
      ...f,
      prenom: prefill.prenom || f.prenom,
      nom: prefill.nom || f.nom,
      email: prefill.email || f.email,
      telephone: prefill.telephone || f.telephone,
      ville: prefill.ville || f.ville,
    }));
  }, []);

  // Retour après un rechargement pendant le paiement mobile money : on rouvre la fenêtre.
  useEffect(() => {
    const pending = readManualPending();
    if (!pending) return;
    // Lu après le montage (localStorage inconnu au rendu serveur).
    /* eslint-disable react-hooks/set-state-in-effect */
    setOrderRef(pending.reference);
    setOrderNumber(pending.number ?? null);
    setOrderToken(pending.token ?? null);
    setPlacedPrenom(pending.prenom);
    setManual(pending);
    setPlacedMethod(pending.method);
    setStep("confirmation");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const closeManual = (outcome: "sent" | "later") => {
    clearManualPending();
    setManual(null);
    setManualOutcome(outcome);
  };

  /** Frais réglés en FCFA dans Réglages (zones, au kilo), affichés dans la devise du client. */
  const price = (xof: number) => shop.format(shop.fromXof(xof));
  const formatPrice = shop.format;

  // Livraison et paiement selon les réglages de la boutique (Admin → Réglages).
  const shopSettings = useStorefrontSettings();
  const deliveryMode = shopSettings?.deliveryMode ?? "zones";
  const options = shopSettings ? deliveryOptions(shopSettings) : [];
  // Mode au kilo : frais calculés par le serveur pour ce panier (même calcul que la commande).
  const quoteItems = items.map((it) => ({ productId: it.productId, quantity: it.quantity }));
  const { data: quote } = useQuery({
    queryKey: ["shipping-quote", quoteItems],
    staleTime: 5 * 60 * 1000,
    queryFn: async () =>
      (await myAxios.post<{ weight: number; options: { id: string; fee: number }[] }>("/storefront/shipping-quote", { items: quoteItems })).data,
    enabled: deliveryMode === "per_kg" && quoteItems.length > 0,
  });
  // Option et moyen choisis : le premier disponible tant que le client n'a rien choisi.
  const livraison = options.some((o) => o.id === form.livraison) ? form.livraison : (options[0]?.id ?? "");
  // PayPal (comme nadirbeauty) : la commande est créée, on reste sur le paiement le temps d'ouvrir
  // PayPal ; en cas d'échec, l'erreur s'affiche et le même bouton réessaie avec la même commande.
  type PayPalPlaced = { reference: string; number: number | null; token: string | null; total: number; cart: string };
  const [paypalPlaced, setPaypalPlaced] = useState<PayPalPlaced | null>(null);
  const [paypalBusy, setPaypalBusy] = useState(false);
  const [paypalError, setPaypalError] = useState<string | null>(null);
  const [paypalLeft, setPaypalLeft] = useState<PayPalPlaced | null>(null);
  // Retour sur cette page sans être passé par /paypal/retour : PayPal fermé sans payer (app installée
  // sur iPhone, où PayPal s'ouvre par-dessus l'app) ou bouton « retour ». La cliente retrouve sa
  // commande, avec le bouton pour payer avec PayPal (ou un autre moyen).
  useEffect(() => {
    if (!paypalLeft) return;
    const url = `/commande/${encodeURIComponent(paypalLeft.reference)}?${paypalLeft.token ? `t=${encodeURIComponent(paypalLeft.token)}&` : ""}paypal=annule`;
    const back = (event?: Event) => {
      if (event?.type === "pageshow" && !(event as PageTransitionEvent).persisted) return;
      if (document.visibilityState === "visible") window.location.replace(url);
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("pageshow", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("pageshow", back);
    };
  }, [paypalLeft]);
  // En dirhams : PayPal et paiement à la livraison ; en euros : PayPal seulement (Wave, Orange Money, carte : FCFA).
  const allMethods: PaymentMethod[] = shopSettings?.paymentMethods ?? [];
  const methods: PaymentMethod[] = methodsForCurrency(allMethods, currency);
  const fcfaOnly = allMethods.filter((m) => !methods.includes(m));
  const paiement = (methods.includes(form.paiement as PaymentMethod) ? form.paiement : methods[0]) as PaymentMethod | undefined;
  const selectedOption = options.find((o) => o.id === livraison);
  const livraisonFee: number | null = !deliveryChargedOnline(deliveryMode)
    ? null
    : deliveryMode === "per_kg"
      ? shop.fromXof(quote?.options.find((o) => o.id === livraison)?.fee ?? 0)
      : shop.fromXof(selectedOption?.price ?? 0);
  // Mode « courier » : le client envoie son livreur, ou la boutique lui en envoie un (prix vu avec le livreur).
  const courier = deliveryMode === "courier";
  const needsAddress = deliveryNeedsAddress(deliveryMode, livraison);
  // Envoi par GP : pour l'étranger, le pays de livraison est demandé.
  const viaGp = courier && livraison === COURIER_GP.id;
  // Remise calculée dans la devise du panier : à revalider si le client change de devise.
  const discount = promoData && promoData.currency === currency ? promoData.discount : 0;
  // Ce que contient la commande : si rien n'a changé, une commande PayPal déjà créée est reprise.
  const cartSignature = JSON.stringify([items.map((it) => [it.productId, it.quantity, it.selectedOptions]), livraison, promoData?.id ?? null, form, currency]);
  const beforeFee = roundAmount(subtotal - discount + (subtotal > 0 ? (livraisonFee ?? 0) : 0), currency);
  // Frais PayPal (réglés dans l'admin) : le serveur fait le même calcul et l'ajoute au total.
  const feeSettings = { paypalFeePercent: shopSettings?.paypalFeePercent ?? 0, paypalFeeFixed: shopSettings?.paypalFeeFixed ?? 0 };
  const paymentFee = paiement ? paymentFeeFor(feeSettings, paiement, beforeFee, currency, shop.madRate) : 0;
  const total = roundAmount(beforeFee + paymentFee, currency);
  const paypalFee = paymentFeeFor(feeSettings, "paypal", beforeFee, currency, shop.madRate);
  const paypalAmount = (amount: number) => paypalEuros(amount, currency, xofRateFor(currency, shop.madRate));

  type PlacedOrder = { order: { reference: string; number?: number | null; total: string | number; paiement: string }; accessToken?: string | null };
  const createOrder = useMutationApi<PlacedOrder, Record<string, unknown>>("/storefront/orders", "POST", {
    onSuccess: (res) => {
      const placed = res.order;
      const token: string | null = res.accessToken ?? null;
      if (placed.paiement === "paypal") {
        // Pas d'écran « commande enregistrée » : direction PayPal, le panier reste tant que PayPal n'est pas ouvert.
        const pending = { reference: placed.reference, number: placed.number ?? null, token, total: Number(placed.total), cart: cartSignature };
        setPaypalPlaced(pending);
        clearDraftKey();
        void startPayPal(pending);
        return;
      }
      setOrderRef(placed.reference);
      setOrderNumber(placed.number ?? null);
      setOrderToken(token);
      setPlacedPrenom(form.prenom);
      setPlacedMethod(placed.paiement);
      // Sans compte : la commande est retrouvable depuis cet appareil.
      rememberOrder({ reference: placed.reference, number: placed.number ?? null, token, total: Number(placed.total), currency, createdAt: new Date().toISOString() });
      clearCart();
      clearDraftKey();
      if (placed.paiement === "card") {
        // Paiement par carte : formulaire Stripe dans une fenêtre, sans quitter le site.
        setCardSheet({ reference: placed.reference, number: placed.number ?? null, token, total: Number(placed.total) });
      }
      if (isManualMethod(placed.paiement)) {
        const pending = { method: placed.paiement, reference: placed.reference, number: placed.number ?? null, token, total: Number(placed.total), prenom: form.prenom, opened: false };
        saveManualPending(pending);
        setManual(pending);
      }
      setStep("confirmation");
    },
    onError: (error) => {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toastMessage(message ?? "Erreur lors de la commande", "error");
    },
  });

  const validatePromo = useMutationApi<{ id: number; discount: number; code: string }, { code: string; orderAmount: number; currency: string }>(
    "/storefront/promo/validate", "POST",
    {
      onSuccess: (data, body) => {
        setPromoData({ ...data, currency: body.currency });
        toastMessage("Code promo appliqué", "success");
      },
      onError: () => {
        setPromoData(null);
        toastMessage("Code promo invalide", "error");
      },
    },
  );

  const update = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const goToStep = (target: Step) => {
    if (target === "livraison" && (!form.prenom.trim() || !form.telephone.trim())) {
      toastMessage("Prénom et téléphone requis", "error");
      return;
    }
    if (target === "livraison" && !isValidPhone(form.telephone)) {
      toastMessage(INVALID_PHONE, "error");
      return;
    }
    if (target === "livraison" && !/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      toastMessage("Email valide requis (il sert au suivi de commande)", "error");
      return;
    }
    if (target === "paiement" && needsAddress && (!form.adresse.trim() || !form.ville.trim())) {
      toastMessage("Adresse et ville requises", "error");
      return;
    }
    if (target === "paiement" && viaGp && !form.country.trim()) {
      toastMessage("Indiquez le pays où le GP doit livrer", "error");
      return;
    }
    if (target === "paiement" && viaGp && form.gpMode === "own" && !isValidPhone(form.gpPhone)) {
      toastMessage(form.gpPhone ? INVALID_GP_PHONE : "Indiquez le numéro de votre GP", "error");
      return;
    }
    if (target === "livraison" || target === "paiement") {
      // Panier gardé avec le contact (« Paniers abandonnés ») + fiche client, même si la commande n'aboutit pas.
      saveCheckoutDraft(
        { prenom: form.prenom, nom: form.nom, email: form.email, telephone: form.telephone, ville: form.ville },
        items,
      );
    }
    setStep(target);
  };

  /** Ouvre PayPal pour la commande créée ; le panier n'est vidé qu'une fois PayPal ouvert. */
  async function startPayPal(order: PayPalPlaced) {
    setPaypalBusy(true);
    setPaypalError(null);
    try {
      await goToPayPal(order.reference, order.token);
      rememberOrder({ reference: order.reference, number: order.number, token: order.token, total: order.total, currency, createdAt: new Date().toISOString() });
      clearCart();
      setPaypalLeft(order);
    } catch (err) {
      setPaypalError(err instanceof Error ? err.message : "PayPal ne répond pas. Réessayez dans un instant.");
      setPaypalBusy(false);
    }
  }

  const submitOrder = () => {
    // Même panier qu'une commande PayPal déjà créée (PayPal n'a pas pu s'ouvrir) : on réessaie avec elle.
    if (paiement === "paypal" && paypalPlaced && paypalPlaced.cart === cartSignature) {
      void startPayPal(paypalPlaced);
      return;
    }
    if (!paiement) {
      toastMessage("Aucun moyen de paiement disponible pour le moment. Contactez la boutique.", "error");
      return;
    }
    createOrder.mutate({
      ...form,
      // Son propre livreur : pas d'adresse de livraison (le serveur l'indique sur la commande).
      ...(needsAddress ? {} : { adresse: "", quartier: "" }),
      // GP seulement pour l'envoi par GP ; « Trouvez-moi un GP » : pas de numéro.
      ...(viaGp ? (form.gpMode === "own" ? {} : { gpPhone: "", gpName: "" }) : { gpMode: null, gpPhone: "", gpName: "" }),
      livraison,
      paiement,
      currency,
      // Le serveur recalcule prix, remise et total depuis la base.
      items: items.map((it) => ({
        productId: it.productId, quantity: it.quantity, selectedOptions: it.selectedOptions,
      })),
      promoCodeId: discount > 0 ? (promoData?.id ?? null) : null,
      draftKey: draftKey(),
    });
  };

  if (step === "confirmation") {
    return (
      <>
        <CheckoutConfirmation
          orderRef={orderRef}
          orderNumber={orderNumber}
          orderToken={orderToken}
          prenom={placedPrenom || form.prenom}
          manualLabel={placedMethod ? PAYMENT_LABELS[placedMethod] : undefined}
          method={placedMethod}
          payment={
            placedMethod === "cash"
              ? "cash"
              : manual
              ? "manual-pending"
              : manualOutcome === "sent"
                ? "manual-sent"
                : manualOutcome === "later"
                  ? "manual-pending"
                  : cardOutcome === "paid"
                    ? "card-paid"
                    : cardSheet || cardOutcome === "pending"
                      ? "card-pending"
                      : undefined
          }
        />
        {cardSheet ? (
          <CardPaymentSheet
            reference={cardSheet.reference}
            number={cardSheet.number}
            token={cardSheet.token}
            total={cardSheet.total}
            onPaid={() => {
              setCardSheet(null);
              setCardOutcome("paid");
              scrollTopAfterSheet();
            }}
            onClose={() => {
              setCardSheet(null);
              setCardOutcome((current) => current ?? "pending");
              scrollTopAfterSheet();
            }}
          />
        ) : null}
        {manual && shopSettings ? (
          <ManualPayment
            method={manual.method}
            settings={shopSettings}
            amount={manual.total}
            reference={manual.reference}
            number={manual.number}
            token={manual.token ?? null}
            opened={manual.opened}
            onOpened={() => {
              const next = { ...manual, opened: true };
              saveManualPending(next);
              setManual(next);
            }}
            onSent={() => closeManual("sent")}
            onLater={() => closeManual("later")}
          />
        ) : null}
      </>
    );
  }

  // Évite le flash avant lecture du cookie client
  if (!hydrated || !cartHydrated) return <ContentLoader />;

  // Départ vers PayPal : le panier vient d'être vidé, on garde l'étape de paiement le temps de quitter la page.
  if (items.length === 0 && !paypalBusy) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-6xl flex-col items-center justify-center px-4 py-16 text-center">
        <h1 className="font-display font-extrabold tracking-tight text-[2rem] text-shop-ink">
          Aucun article à commander
        </h1>
        <Link href="/produits" className="mt-6 bg-shop-accent px-8 py-4 text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-white rounded-full">
          Voir les produits
        </Link>
      </div>
    );
  }

  const inputCls = "w-full border border-stone-300 px-4 py-3 text-sm text-shop-ink focus:border-shop-accent focus:outline-none transition-colors";
  const labelCls = "mb-1.5 block text-[0.58rem] font-semibold uppercase tracking-[0.16em] text-stone-500";
  /** Choix de livraison (zones, au kilo, ou livreur) : avant l'adresse en mode « courier ». */
  const deliveryChoices = (
  <div>
    <label className={labelCls}>{deliveryMode === "zones" ? "Zone de livraison" : deliveryMode === "courier" ? "Qui livre votre commande ?" : "Mode de livraison"}</label>
    <div className="space-y-2">
      {options.map((o) => {
        const fee = deliveryMode === "per_kg" ? quote?.options.find((q) => q.id === o.id)?.fee : o.price;
        return (
          <label
            key={o.id}
            className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition-colors hover:border-shop-accent ${livraison === o.id ? "border-shop-accent bg-shop-accent-soft/40" : "border-stone-300"}`}
          >
            <input type="radio" name="livraison" value={o.id} checked={livraison === o.id} onChange={(e) => {
                update("livraison", e.target.value);
                // GP = international : on ne laisse pas « Sénégal » pré-rempli.
                if (e.target.value === COURIER_GP.id) {
                  if (form.country.trim() === "Sénégal") update("country", "");
                  if (form.ville.trim() === "Dakar") update("ville", "");
                }
              }} className="accent-shop-accent" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-shop-ink">{o.name}</p>
              {o.delay ? <p className="text-[0.72rem] text-stone-500">{o.delay}</p> : null}
              {o.perKg ? <p className="text-[0.72rem] text-stone-500">{price(o.perKg)} / kg</p> : null}
            </div>
            {deliveryChargedOnline(deliveryMode) && fee != null ? (
              <span className="text-sm font-bold text-shop-ink">{fee > 0 ? price(fee) : "Offerte"}</span>
            ) : null}
          </label>
        );
      })}
    </div>
    {deliveryMode === "whatsapp" ? (
      <p className="mt-2 flex items-start gap-1.5 text-[0.75rem] leading-relaxed text-stone-500">
        <span aria-hidden>💬</span>
        Les frais de livraison se règlent à part, sur WhatsApp avec la boutique, après votre commande.
      </p>
    ) : courier ? (
      <p className="mt-2 flex items-start gap-1.5 text-[0.75rem] leading-relaxed text-stone-500">
        <span aria-hidden>🛵</span>
        Le site n&apos;encaisse que vos articles. La livraison ne passe pas par la boutique : son prix se convient directement avec le livreur (ou le GP pour l&apos;étranger).
      </p>
    ) : deliveryMode === "per_kg" && quote ? (
      <p className="mt-2 text-[0.72rem] text-stone-500">Poids du colis : {formatWeight(quote.weight)}. Frais calculés au poids, payés avec la commande.</p>
    ) : null}
  </div>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="mb-8 font-display font-extrabold tracking-tight text-[2rem]  text-shop-ink sm:text-[2rem]">
        Finaliser la commande
      </h1>

      <div ref={stepsTop}>
        <CheckoutStepper step={step} />
      </div>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-3">
        {/* Form steps */}
        <div className="lg:col-span-2">
          {step === "info" && (
            <div className="space-y-5">
              <h2 className="font-display font-extrabold tracking-tight text-[1.3rem] text-shop-ink">Vos informations</h2>
              {!customer ? (
                <p className="-mt-2 text-sm text-stone-500">
                  Pas besoin de compte pour commander.{" "}
                  <Link href="/compte" className="font-semibold text-shop-ink underline underline-offset-2">
                    Déjà client ? Se connecter
                  </Link>
                </p>
              ) : null}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Prénom *</label>
                  <input className={inputCls} value={form.prenom} onChange={(e) => update("prenom", e.target.value)} placeholder={sample.prenom} />
                </div>
                <div>
                  <label className={labelCls}>Nom</label>
                  <input className={inputCls} value={form.nom} onChange={(e) => update("nom", e.target.value)} placeholder={sample.nom} />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelCls}>Email</label>
                  <input className={inputCls} type="email" value={form.email} onChange={(e) => update("email", e.target.value)} placeholder={sample.email} />
                </div>
                <div>
                  <label className={labelCls}>Téléphone *</label>
                  <PhoneInput className={inputCls} value={form.telephone} onChange={(v) => update("telephone", v)} />
                </div>
              </div>
              <button onClick={() => goToStep("livraison")} className="bg-shop-accent px-8 py-4 text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-white transition-colors hover:bg-shop-accent-dark rounded-full">
                Continuer vers la livraison
              </button>
            </div>
          )}

          {step === "livraison" && (
            <div className="space-y-5">
              <h2 className="font-display font-extrabold tracking-tight text-[1.3rem] text-shop-ink">{courier ? "Livraison" : "Adresse de livraison"}</h2>
              {courier ? deliveryChoices : null}
              {needsAddress ? (
              <>
              <div>
                <label className={labelCls}>Adresse *</label>
                <input className={inputCls} value={form.adresse} onChange={(e) => update("adresse", e.target.value)} placeholder="Rue 10, Cité Keur Gorgui" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Quartier</label>
                  <input className={inputCls} value={form.quartier} onChange={(e) => update("quartier", e.target.value)} placeholder="Plateau" />
                </div>
                <div>
                  <label className={labelCls}>Ville *</label>
                  <input className={inputCls} value={form.ville} onChange={(e) => update("ville", e.target.value)} placeholder={viaGp ? "Paris" : "Dakar"} />
                </div>
              </div>
              <div>
                <label className={labelCls}>{viaGp ? "Pays *" : "Pays"}</label>
                <input className={inputCls} value={form.country} onChange={(e) => update("country", e.target.value)} placeholder={viaGp ? "France" : undefined} />
                {viaGp ? (
                  <div className="mt-4 space-y-3 rounded-xl border border-shop-accent/30 bg-shop-accent-soft/30 p-4">
                    <p className="text-[0.8rem] leading-relaxed text-shop-ink">
                      Votre colis est remis à un GP (transporteur) qui vous l&apos;achemine. Le prix du GP se règle directement avec lui, il n&apos;est pas payé sur le site.
                    </p>
                    <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Votre GP">
                      {GP_MODES.map((key) => (
                        <button
                          key={key}
                          type="button"
                          role="radio"
                          aria-checked={form.gpMode === key}
                          onClick={() => setForm((f) => ({ ...f, gpMode: key }))}
                          className={`min-h-11 rounded-xl border-2 px-2 text-[0.84rem] font-semibold transition-colors ${form.gpMode === key ? "border-shop-accent bg-white text-shop-accent" : "border-stone-300 bg-white/60 text-stone-600"}`}
                        >
                          {GP_MODE_LABELS[key]}
                        </button>
                      ))}
                    </div>
                    {form.gpMode === "shop" ? (
                      <p className="rounded-xl bg-white px-3 py-2.5 text-[0.8rem] leading-relaxed text-shop-ink">
                        📲 Après votre commande, nous vous écrivons sur WhatsApp et par e-mail pour vous trouver un GP et convenir avec vous de son prix.
                      </p>
                    ) : (
                      <>
                        <div>
                          <label className={labelCls}>Numéro du GP *</label>
                          <PhoneInput className={inputCls} value={form.gpPhone} onChange={(v) => update("gpPhone", v)} />
                        </div>
                        <div>
                          <label className={labelCls}>Nom du GP (facultatif)</label>
                          <input className={inputCls} value={form.gpName} onChange={(e) => update("gpName", e.target.value)} placeholder="Ex. Moussa GP Paris" />
                        </div>
                        <p className="text-[0.75rem] leading-relaxed text-stone-500">Nous appelons votre GP pour lui remettre le colis.</p>
                      </>
                    )}
                  </div>
                ) : null}
              </div>
              </>
              ) : (
                <p className="rounded-xl bg-shop-accent-soft/40 p-4 text-[0.82rem] leading-relaxed text-shop-ink">
                  Après votre commande, nous vous écrivons sur WhatsApp et par e-mail pour convenir du moment où votre livreur peut récupérer le colis.
                </p>
              )}
              {!courier ? deliveryChoices : null}
              <div>
                <label className={labelCls}>Notes (optionnel)</label>
                <textarea className={inputCls} rows={2} value={form.notes} onChange={(e) => update("notes", e.target.value)} placeholder="Instructions de livraison…" />
              </div>
              <div className="flex gap-3">
                <button onClick={() => setStep("info")} className="border border-stone-300 px-6 py-4 text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-stone-600 hover:border-shop-accent">← Retour</button>
                <button onClick={() => goToStep("paiement")} className="flex-1 bg-shop-accent px-8 py-4 text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-white hover:bg-shop-accent-dark rounded-full">Continuer vers le paiement</button>
              </div>
            </div>
          )}

          {step === "paiement" && (
            <div className="space-y-5">
              <h2 className="font-display font-extrabold tracking-tight text-[1.3rem] text-shop-ink">Mode de paiement</h2>
              <div className="space-y-2">
                {methods.length === 0 ? (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    Le paiement en ligne sera bientôt disponible. Contactez la boutique sur WhatsApp pour commander.
                  </p>
                ) : null}
                {fcfaOnly.length > 0 && methods.length > 0 ? (
                  <p className="rounded-xl bg-shop-bg px-3 py-2 text-[0.75rem] text-stone-600">
                    En {CURRENCY_SHORT[currency]}, le paiement se fait par {methods.map((m) => PAYMENT_LABELS[m] ?? m).join(" ou ")}.{" "}
                    {fcfaOnly.map((m) => PAYMENT_LABELS[m] ?? m).join(", ")} : passez la devise en FCFA (en haut de la page).
                  </p>
                ) : null}
                {methods
                  .map((id) =>
                    id === "card"
                      ? { id, label: "Carte bancaire", desc: "Paiement sécurisé par Stripe, sans quitter le site", logo: <StripeMark size={40} />, extra: <CardBrands size={20} /> }
                      : id === "paypal"
                        ? { id, label: "PayPal", desc: `${currency === "EUR" ? "Paiement sécurisé PayPal" : `Payé en euros : ${paypalAmount(beforeFee + paypalFee)}${currency === "XOF" ? " (taux fixe)" : ""}`}${paypalFee > 0 ? ` · frais PayPal inclus (${formatPrice(paypalFee)})` : ""}`, logo: <PayPalMark size={40} />, extra: null }
                        : id === "cash"
                          ? { id, label: "Paiement à la livraison", desc: "Vous payez au livreur à la réception (espèces, Wave ou Orange Money)", logo: <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-shop-accent-soft text-shop-accent"><Banknote size={22} /></span>, extra: null }
                        : { id, label: PAYMENT_LABELS[id as "wave"], desc: `Payez dans l'app ${PAYMENT_LABELS[id]}, puis envoyez la capture du reçu`, logo: <MethodLogo method={id} size={40} />, extra: null },
                  )
                  .map((m) => (
                  <label
                    key={m.id}
                    className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-4 transition-colors ${paiement === m.id ? "border-shop-ink bg-white ring-1 ring-shop-ink" : "border-stone-300 hover:border-shop-ink"}`}
                  >
                    <input type="radio" name="paiement" value={m.id} checked={paiement === m.id} onChange={(e) => update("paiement", e.target.value)} className="sr-only" />
                    {m.logo}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-shop-ink">{m.label}</p>
                      <p className="text-[0.72rem] text-stone-500">{m.desc}</p>
                      {m.extra ? <div className="mt-1.5">{m.extra}</div> : null}
                    </div>
                    <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${paiement === m.id ? "border-shop-ink" : "border-stone-300"}`}>
                      {paiement === m.id ? <span className="h-2.5 w-2.5 rounded-full bg-shop-ink" /> : null}
                    </span>
                  </label>
                ))}
              </div>
              {/* Code promo */}
              <div className="border-t border-stone-200 pt-5">
                <label className={labelCls}>Code promo</label>
                <div className="flex gap-2">
                  <input className={inputCls} value={promoCode} onChange={(e) => setPromoCode(e.target.value)} placeholder="SAISON10" />
                  <button
                    onClick={() => validatePromo.mutate({ code: promoCode, orderAmount: subtotal, currency })}
                    disabled={validatePromo.isPending || !promoCode}
                    className="border border-shop-accent px-6 text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-shop-accent hover:bg-shop-accent-dark hover:text-white disabled:opacity-50"
                  >
                    Appliquer
                  </button>
                </div>
                {promoData && (
                  <p className="mt-2 text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-green-700">
                    ✓ {promoData.code} appliqué — remise {formatPrice(promoData.discount)}
                  </p>
                )}
              </div>
              {paiement === "paypal" && paypalError ? (
                <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                  {paypalError} Appuyez à nouveau sur le bouton pour réessayer.
                </p>
              ) : null}
              <div className="flex gap-3">
                <button onClick={() => setStep("livraison")} className="border border-stone-300 px-6 py-4 text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-stone-600 hover:border-shop-accent">← Retour</button>
                <button
                  onClick={submitOrder}
                  disabled={createOrder.isPending || paypalBusy || !paiement}
                  className="flex-1 bg-shop-accent px-8 py-4 text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-white hover:bg-shop-accent-dark disabled:opacity-50 rounded-full"
                >
                  {paypalBusy && paiement === "paypal"
                    ? "Ouverture de PayPal…"
                    : createOrder.isPending
                    ? "Envoi en cours…"
                    : paiement === "cash"
                      ? `Confirmer la commande · ${formatPrice(total)}`
                    : paiement === "card"
                      ? `Payer par carte · ${formatPrice(total)}`
                      : paiement === "paypal"
                        ? `Payer avec PayPal · ${paypalAmount(total)}`
                      : paiement
                        ? `Payer avec ${PAYMENT_LABELS[paiement]} · ${formatPrice(total)}`
                        : "Paiement indisponible"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Résumé sticky */}
        <CheckoutSummary
          discount={discount}
          livraisonLabel={selectedOption && !courier ? `Livraison · ${selectedOption.name}` : "Livraison"}
          livraisonFee={livraisonFee}
          livraisonNote={courier ? deliveryPriceNote(selectedOption?.name) : undefined}
          total={total}
          paymentFee={paymentFee}
          paymentFeeLabel={paiement ? `Frais ${PAYMENT_LABELS[paiement]}` : undefined}
          // Commande dans la devise du client : aucun montant en francs CFA quand il paie en DH ou en €.
          payNote={null}
        />
      </div>
    </div>
  );
}