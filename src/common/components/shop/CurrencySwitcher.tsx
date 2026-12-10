"use client";
import { useEffect } from "react";
import { useFetch } from "@/hooks/useApi";
import { useCurrency, useCurrencyStore } from "@/store/useCurrencyStore";
import { CURRENCIES, CURRENCY_SHORT, currencyForTimezone, type Currency } from "@/lib/currency";
import type { DeliverySettings } from "@/lib/delivery";
import type { PaymentMethod, PaymentSettings } from "@/lib/payments";

export type StorefrontSettings = DeliverySettings &
  PaymentSettings & {
    usdRate: number;
    madRate: number;
    paypalFeePercent?: number;
    paypalFeeFixed?: number;
    country: string | null;
    currency: Currency;
    cardPayments?: boolean;
    paymentMethods: PaymentMethod[];
    stripePublishableKey?: string | null;
  };

/** Réglages publics (tarifs + devise détectée par IP), partagés par toute la vitrine. */
export function useStorefrontSettings() {
  const { data } = useFetch<StorefrontSettings>("storefront-settings", "/storefront/settings");
  return data?.results[0];
}

/** Sélecteur de devise ; applique aussi la devise détectée d'après le pays. */
export default function CurrencySwitcher({ className = "" }: { className?: string }) {
  const settings = useStorefrontSettings();
  const setDetected = useCurrencyStore((s) => s.setDetected);
  const choose = useCurrencyStore((s) => s.choose);
  const currency = useCurrency();

  useEffect(() => {
    if (!settings) return;
    // Le fuseau du téléphone l'emporte sur l'IP (Relais privé iCloud, VPN : IP européenne au Sénégal).
    let timezone: string | undefined;
    try {
      timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      timezone = undefined;
    }
    setDetected(currencyForTimezone(timezone) ?? settings.currency, settings.madRate);
  }, [settings, setDetected]);

  return (
    <label className={`relative inline-flex items-center ${className}`}>
      <span className="sr-only">Devise</span>
      <select
        value={currency}
        onChange={(e) => choose(e.target.value as Currency)}
        className="cursor-pointer appearance-none rounded-full bg-black/5 py-0.5 pl-2.5 pr-6 text-[0.72rem] font-semibold text-inherit outline-none hover:bg-black/10 [&>option]:text-shop-ink"
      >
        {CURRENCIES.map((c) => (
          <option key={c} value={c}>
            {CURRENCY_SHORT[c]}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-2 text-[0.55rem]">▼</span>
    </label>
  );
}
