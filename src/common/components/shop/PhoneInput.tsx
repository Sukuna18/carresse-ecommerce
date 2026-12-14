"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  callingCode,
  DEFAULT_PHONE_COUNTRY,
  formatAsYouType,
  invalidPhoneMessage,
  isValidPhone,
  parsePhone,
  phoneCountries,
  type CountryCode,
} from "@/lib/phone";

function Flag({ country, className }: { country: CountryCode; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/flags/${country.toLowerCase()}.svg`} alt="" loading="lazy" className={cn("h-[14px] w-[21px] shrink-0 rounded-[2px] object-cover shadow-[0_0_0_1px_rgba(0,0,0,0.08)]", className)} />;
}

/** Sépare une valeur (enregistrée ou saisie) en pays + chiffres nationaux. */
function split(value: string, fallback: CountryCode) {
  const parsed = parsePhone(value, fallback);
  if (parsed?.country) return { country: parsed.country, national: String(parsed.nationalNumber) };
  // Pas encore lisible : on garde ce qui suit un « +indicatif » connu.
  const digits = value.replace(/\D/g, "");
  const code = callingCode(fallback).slice(1);
  return { country: fallback, national: value.trim().startsWith("+") && digits.startsWith(code) ? digits.slice(code.length) : digits };
}

/**
 * Champ téléphone avec le drapeau et l'indicatif du pays (liste avec recherche), le numéro mis
 * en forme pendant la saisie et contrôlé pour ce pays (comme nadirbeauty). `onChange` reçoit le
 * format international (+221771234567), ou "" quand le champ est vide.
 */
export default function PhoneInput({
  id,
  value,
  onChange,
  defaultCountry = DEFAULT_PHONE_COUNTRY,
  placeholder,
  className,
  required,
  disabled,
  autoComplete = "tel",
  showError = true,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  defaultCountry?: CountryCode;
  placeholder?: string;
  /** Mêmes classes que les autres champs de la page (bordure, hauteur, arrondi). */
  className?: string;
  required?: boolean;
  disabled?: boolean;
  autoComplete?: string;
  /** Affiche « Numéro invalide » sous le champ une fois quitté. */
  showError?: boolean;
}) {
  const [country, setCountry] = useState<CountryCode>(() => split(value, defaultCountry).country);
  const [national, setNational] = useState(() => split(value, defaultCountry).national);
  const [touched, setTouched] = useState(false);
  const [picking, setPicking] = useState(false);
  const lastSent = useRef(value);

  // Valeur posée de l'extérieur (pré-remplissage, compte client) : on la relit.
  useEffect(() => {
    if (value === lastSent.current) return;
    lastSent.current = value;
    const next = split(value, value ? country : defaultCountry);
    setCountry(next.country);
    setNational(next.national);
  }, [value, country, defaultCountry]);

  function emit(nextCountry: CountryCode, nextNational: string) {
    const digits = nextNational.replace(/\D/g, "");
    const out = digits ? `${callingCode(nextCountry)}${digits}` : "";
    lastSent.current = out;
    onChange(out);
  }

  function type(text: string) {
    // Numéro collé avec son +indicatif : le pays suit.
    if (text.trim().startsWith("+") || text.trim().startsWith("00")) {
      const parsed = parsePhone(text, country);
      if (parsed?.country) {
        setCountry(parsed.country);
        setNational(String(parsed.nationalNumber));
        emit(parsed.country, String(parsed.nationalNumber));
        return;
      }
    }
    const digits = text.replace(/\D/g, "").slice(0, 15);
    setNational(digits);
    emit(country, digits);
  }

  const shown = national ? formatAsYouType(national, country) : "";
  const invalid = showError && touched && national.length > 0 && !isValidPhone(`${callingCode(country)}${national}`);

  return (
    <div>
      <div
        className={cn(
          className,
          "flex items-stretch overflow-hidden !px-0 !py-0 focus-within:border-shop-accent",
          invalid && "!border-red-400",
          disabled && "opacity-60",
        )}
      >
        <button
          type="button"
          disabled={disabled}
          onClick={() => setPicking(true)}
          aria-label={`Indicatif : ${callingCode(country)}. Changer de pays`}
          className="flex shrink-0 items-center gap-1.5 border-r border-stone-200 pl-3 pr-2 text-[0.92rem] font-semibold text-shop-ink"
        >
          <Flag country={country} />
          <span className="tabular-nums">{callingCode(country)}</span>
          <ChevronDown className="h-3.5 w-3.5 opacity-50" />
        </button>
        <input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete={autoComplete}
          required={required}
          disabled={disabled}
          value={shown}
          onChange={(event) => type(event.target.value)}
          onBlur={() => setTouched(true)}
          placeholder={placeholder ?? (country === "SN" ? "77 123 45 67" : "")}
          aria-invalid={invalid || undefined}
          className="min-h-[46px] min-w-0 flex-1 bg-transparent px-3 text-[16px] text-shop-ink outline-none"
        />
      </div>
      {invalid ? <p className="mt-1 text-[0.76rem] font-semibold text-red-700">{invalidPhoneMessage(country)}</p> : null}
      {picking ? (
        <CountryPicker
          current={country}
          onClose={() => setPicking(false)}
          onPick={(next) => {
            setCountry(next);
            setPicking(false);
            emit(next, national);
          }}
        />
      ) : null}
    </div>
  );
}

/** Liste des pays avec recherche : en bas de l'écran sur téléphone, au centre sur ordinateur. */
function CountryPicker({ current, onPick, onClose }: { current: CountryCode; onPick: (country: CountryCode) => void; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const { favorites, others } = useMemo(() => phoneCountries("fr"), []);
  const search = query.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const matches = (entry: { code: string; name: string; dial: string }) =>
    !search ||
    entry.name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(search) ||
    entry.dial.includes(search.replace(/^\+?/, "+")) ||
    entry.code.toLowerCase() === search;
  const list = search ? [...favorites, ...others].filter(matches) : null;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const row = (entry: { code: CountryCode; name: string; dial: string }) => (
    <li key={entry.code}>
      <button
        type="button"
        onClick={() => onPick(entry.code)}
        className={cn(
          "flex min-h-12 w-full items-center gap-3 rounded-[12px] px-3 text-left text-[0.92rem] text-shop-ink",
          entry.code === current ? "bg-shop-accent-soft font-bold" : "hover:bg-black/[0.03]",
        )}
      >
        <Flag country={entry.code} />
        <span className="min-w-0 flex-1 truncate">{entry.name}</span>
        <span className="tabular-nums text-shop-muted">{entry.dial}</span>
      </button>
    </li>
  );

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/45 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Choisir l'indicatif du pays"
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[85dvh] w-full max-w-[440px] flex-col rounded-t-[24px] bg-white pb-[env(safe-area-inset-bottom)] sm:rounded-[24px]"
      >
        <div className="flex items-center gap-2 border-b border-black/[0.06] p-3">
          <label className="flex h-11 flex-1 items-center gap-2 rounded-full bg-stone-100 px-3">
            <Search className="h-4 w-4 opacity-50" />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Pays ou indicatif (ex. France, +33)"
              className="min-w-0 flex-1 bg-transparent text-[16px] text-shop-ink outline-none"
            />
          </label>
          <button type="button" onClick={onClose} aria-label="Fermer" className="grid h-11 w-11 place-items-center rounded-full bg-stone-100">
            <X className="h-4 w-4" />
          </button>
        </div>
        <ul className="flex-1 overflow-y-auto overscroll-contain p-2">
          {list ? (
            list.length ? list.map(row) : <li className="px-3 py-6 text-center text-[0.88rem] text-shop-muted">Aucun pays trouvé</li>
          ) : (
            <>
              {favorites.map(row)}
              <li className="mx-3 my-2 h-px bg-black/[0.06]" aria-hidden />
              {others.map(row)}
            </>
          )}
        </ul>
      </div>
    </div>
  );
}
