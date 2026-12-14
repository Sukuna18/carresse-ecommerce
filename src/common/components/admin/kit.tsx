"use client";

import { BRAND } from "@/config/brand";
/**
 * Admin UI kit — the single source of the admin's look.
 *
 * Light, calm, Shopify-like UI built mobile-first: every interactive target
 * is ≥ 44px, lists collapse to one column on phones, and the page header holds
 * the menu button on small screens. Pages compose these pieces instead of
 * styling things themselves, so the whole admin stays consistent.
 */

import {
  createContext,
  useContext,
  useEffect,
  type ButtonHTMLAttributes,
  type ComponentProps,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Loader2, Menu, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/money";

/* ─── Tokens ──────────────────────────────────────────────────────────────── */

export const ADMIN_ACCENT = BRAND.colors.accent;

export const TONES = {
  amber: "bg-[#FEF3C7] text-[#92400E]",
  green: "bg-[#D1FAE5] text-[#065F46]",
  blue: "bg-[#DBEAFE] text-[#1E40AF]",
  red: "bg-[#FEE2E2] text-[#991B1B]",
  gray: "bg-[#F1EFED] text-[#57534E]",
  brand: "bg-[#FDECE9] text-shop-accent",
} as const;

export type Tone = keyof typeof TONES;

/* ─── Shell context (menu drawer on phones) ───────────────────────────────── */

const AdminShellContext = createContext<{ openMenu: () => void }>({ openMenu: () => {} });

export function AdminShellProvider({ openMenu, children }: { openMenu: () => void; children: ReactNode }) {
  return <AdminShellContext.Provider value={{ openMenu }}>{children}</AdminShellContext.Provider>;
}

/* ─── Page ────────────────────────────────────────────────────────────────── */

/**
 * Page frame: sticky header (menu button on phones, optional back link,
 * title, actions) and a centred content column.
 */
export function AdminPage({
  title,
  subtitle,
  back,
  actions,
  width = "default",
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Href of the parent page; shows a back arrow instead of the menu button. */
  back?: string;
  actions?: ReactNode;
  width?: "default" | "narrow" | "wide";
  children: ReactNode;
}) {
  const { openMenu } = useContext(AdminShellContext);
  const maxWidth = width === "narrow" ? "max-w-[960px]" : width === "wide" ? "max-w-none" : "max-w-none";

  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-20 border-b border-[#ECE7E3]/70 bg-[#F6F4F2]/85 backdrop-blur-xl">
        <div className={cn("flex min-h-[60px] items-center gap-2 px-4 md:min-h-[68px] md:px-6", maxWidth)}>
          {back ? (
            <Link
              href={back}
              aria-label="Retour"
              className="-ml-2 grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[#1C1917] transition hover:bg-[#EFE9E5]"
            >
              <ChevronLeft className="h-5 w-5" />
            </Link>
          ) : (
            <button
              type="button"
              onClick={openMenu}
              aria-label="Ouvrir le menu"
              className="-ml-2 grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[#1C1917] transition hover:bg-[#EFE9E5] md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
          )}
          <div className="min-w-0 flex-1 py-2">
            <h1 className="truncate font-[family-name:var(--font-display)] text-[1.3rem] font-semibold leading-tight tracking-[-0.01em] text-[#1C1917] md:text-[1.55rem]">
              {title}
            </h1>
            {subtitle ? <p className="truncate text-[0.8rem] text-[#78716C]">{subtitle}</p> : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
        </div>
      </header>
      <div className={cn("px-4 pb-28 pt-4 md:px-6 md:pb-16 md:pt-6", maxWidth)}>{children}</div>
    </div>
  );
}

/* ─── Surfaces ────────────────────────────────────────────────────────────── */

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("rounded-[18px] border border-[#ECE7E3] bg-white", className)}>{children}</div>;
}

export function Section({
  title,
  action,
  className,
  children,
}: {
  title?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card className={cn("p-4 md:p-5", className)}>
      {title || action ? (
        <div className="mb-3 flex items-center justify-between gap-3">
          {title ? (
            <h2 className="text-[0.74rem] font-bold uppercase tracking-[0.07em] text-[#78716C]">{title}</h2>
          ) : (
            <span />
          )}
          {action}
        </div>
      ) : null}
      {children}
    </Card>
  );
}

/** Main column + side column on large screens, one column below 1100px. */
export function TwoColumns({ main, side }: { main: ReactNode; side: ReactNode }) {
  return (
    <div className="grid items-start gap-4 min-[1100px]:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-4">{main}</div>
      <div className="flex min-w-0 flex-col gap-4">{side}</div>
    </div>
  );
}

/* ─── Lists ───────────────────────────────────────────────────────────────── */

export function List({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <ul className="divide-y divide-[#F1ECE8]">{children}</ul>
    </Card>
  );
}

/**
 * One tappable list line. `leading` (checkbox, thumbnail) and `trailing`
 * (amount, badge) sit outside the link so they stay independently clickable.
 */
export function ListRow({
  href,
  onClick,
  leading,
  title,
  meta,
  badge,
  trailing,
  chevron = true,
}: {
  href?: string;
  onClick?: () => void;
  leading?: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  badge?: ReactNode;
  trailing?: ReactNode;
  chevron?: boolean;
}) {
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.95rem] font-bold text-[#1C1917]">{title}</span>
        {meta || badge ? (
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8rem] text-[#78716C]">
            {badge}
            {meta}
          </span>
        ) : null}
      </span>
      {trailing ? <span className="shrink-0 text-right text-[0.92rem] font-bold text-[#1C1917]">{trailing}</span> : null}
      {chevron && (href || onClick) ? <ChevronRight className="h-4 w-4 shrink-0 text-[#A8A29E]" /> : null}
    </>
  );
  const rowClass = "flex min-w-0 flex-1 items-center gap-3 py-3 pr-4 text-left";

  return (
    <li className="flex items-center gap-1 pl-4 transition-colors hover:bg-[#FBF9F8]">
      {leading ? <span className="shrink-0">{leading}</span> : null}
      {href ? (
        <Link href={href} className={rowClass}>
          {body}
        </Link>
      ) : onClick ? (
        <button type="button" onClick={onClick} className={rowClass}>
          {body}
        </button>
      ) : (
        <div className={rowClass}>{body}</div>
      )}
    </li>
  );
}

export function Thumb({ src, alt = "" }: { src?: string | null; alt?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className="h-12 w-12 rounded-xl border border-[#EFE9E5] bg-[#F3EEEB] object-cover" />
  ) : (
    <span className="block h-12 w-12 rounded-xl border border-[#EFE9E5] bg-[#F3EEEB]" />
  );
}

export function Checkbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <label className="-my-2 -ml-2 grid h-11 w-11 cursor-pointer place-items-center" aria-label={label}>
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="h-[18px] w-[18px] cursor-pointer accent-shop-accent"
      />
    </label>
  );
}

/* ─── Badges & chips ──────────────────────────────────────────────────────── */

export function Badge({ tone = "gray", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-[0.74rem] font-bold",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export type ChipOption<T extends string> = { value: T; label: string; count?: number };

/** Horizontally scrolling filter pills (never wrap, so they work on phones). */
export function FilterChips<T extends string>({
  options,
  value,
  onChange,
  variant = "dark",
  label,
}: {
  options: ChipOption<T>[];
  value: T;
  onChange: (value: T) => void;
  variant?: "dark" | "brand";
  label: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[0.84rem] font-semibold transition-colors",
              active
                ? variant === "brand"
                  ? "border-shop-accent bg-shop-accent text-white"
                  : "border-[#1C1917] bg-[#1C1917] text-white"
                : "border-[#E7E1DC] bg-white text-[#57534E] hover:border-[#D6CCC6] hover:text-[#1C1917]",
            )}
          >
            {option.label}
            {option.count !== undefined ? <span className="opacity-70">{option.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

/* ─── Buttons ─────────────────────────────────────────────────────────────── */

const BUTTON_VARIANTS = {
  primary: "bg-[#1C1917] text-white hover:bg-black hover:shadow-[0_8px_20px_rgba(28,25,23,0.2)]",
  accent: "bg-shop-accent text-white hover:bg-[#C9331F]",
  secondary: "border border-[#E2DBD6] bg-white text-[#1C1917] hover:bg-[#FAF7F5]",
  green: "bg-[#047857] text-white hover:bg-[#065F46]",
  blue: "bg-[#1D4ED8] text-white hover:bg-[#1E40AF]",
  dark: "bg-[#1C1917] text-white hover:bg-black",
  danger: "text-[#B91C1C] hover:bg-[#FEF2F2]",
  ghost: "text-[#57534E] hover:bg-[#EFE9E5] hover:text-[#1C1917]",
} as const;

export type ButtonVariant = keyof typeof BUTTON_VARIANTS;

function buttonClass(variant: ButtonVariant, size: "md" | "sm", block?: boolean) {
  return cn(
    "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl font-bold transition-all active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:h-[18px] [&_svg]:w-[18px] [&_svg]:shrink-0",
    size === "md" ? "min-h-11 px-4 text-[0.9rem]" : "min-h-10 px-3 text-[0.84rem]",
    block && "w-full",
    BUTTON_VARIANTS[variant],
  );
}

export function Btn({
  variant = "secondary",
  size = "md",
  block,
  loading,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: "md" | "sm";
  block?: boolean;
  loading?: boolean;
}) {
  return (
    <button
      type="button"
      {...props}
      disabled={props.disabled || loading}
      className={cn(buttonClass(variant, size, block), className)}
    >
      {loading ? <Loader2 className="animate-spin" /> : null}
      {children}
    </button>
  );
}

export function BtnLink({
  href,
  variant = "secondary",
  size = "md",
  block,
  className,
  children,
}: {
  href: string;
  variant?: ButtonVariant;
  size?: "md" | "sm";
  block?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const light = variant === "primary" || variant === "accent" || variant === "green" || variant === "blue" || variant === "dark";
  return (
    <Link
      href={href}
      className={cn(buttonClass(variant, size, block), className)}
      // `a { color: inherit }` in globals.css beats Tailwind text classes.
      style={light ? { color: "#ffffff" } : undefined}
    >
      {children}
    </Link>
  );
}

/* ─── Forms ───────────────────────────────────────────────────────────────── */

export const INPUT_CLASS =
  "w-full rounded-xl border border-[#E2DBD6] bg-white px-3.5 text-[0.95rem] font-medium text-[#1C1917] outline-none transition placeholder:font-normal placeholder:text-[#A8A29E] focus:border-shop-accent focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--shop-accent)_12%,transparent)]";

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[0.84rem] font-bold text-[#44403C]">{label}</span>
      {children}
      {error ? (
        <span className="text-[0.78rem] font-semibold text-[#B91C1C]">{error}</span>
      ) : hint ? (
        <span className="text-[0.78rem] text-[#78716C]">{hint}</span>
      ) : null}
    </label>
  );
}

export function TextInput({ className, ...props }: ComponentProps<"input">) {
  return <input {...props} className={cn(INPUT_CLASS, "min-h-[46px]", className)} />;
}

export function TextArea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea {...props} className={cn(INPUT_CLASS, "min-h-[110px] resize-y py-3 leading-relaxed", className)} />;
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...props} className={cn(INPUT_CLASS, "min-h-[46px] cursor-pointer", className)}>
      {children}
    </select>
  );
}

export function SearchField({
  value,
  onChange,
  placeholder = "Rechercher",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="flex h-12 min-h-12 w-full min-w-0 shrink-0 items-center gap-2.5 rounded-2xl border border-[#E7E1DC] bg-white px-3.5 focus-within:border-shop-accent focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--shop-accent)_10%,transparent)]">
      <Search className="h-[18px] w-[18px] shrink-0 text-[#78716C]" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-full min-w-0 flex-1 bg-transparent text-[0.95rem] text-[#1C1917] outline-none placeholder:text-[#A8A29E]"
      />
      {value ? (
        <button type="button" onClick={() => onChange("")} aria-label="Effacer" className="grid h-8 w-8 place-items-center rounded-lg text-[#A8A29E] hover:text-[#1C1917]">
          <X className="h-4 w-4" />
        </button>
      ) : null}
    </label>
  );
}

/** On/off switch rendered as a full-width tappable row. */
export function SwitchRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: ReactNode;
  hint?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-12 w-full items-center justify-between gap-3 text-left"
    >
      <span className="min-w-0">
        <span className="block text-[0.92rem] font-semibold text-[#1C1917]">{label}</span>
        {hint ? <span className="block text-[0.78rem] text-[#78716C]">{hint}</span> : null}
      </span>
      <span
        className={cn(
          "relative h-[26px] w-11 shrink-0 rounded-full transition-colors",
          checked ? "bg-shop-accent" : "bg-[#D6D3D1]",
        )}
      >
        <span
          className={cn(
            "absolute top-[3px] h-5 w-5 rounded-full bg-white shadow transition-all",
            checked ? "left-[21px]" : "left-[3px]",
          )}
        />
      </span>
    </button>
  );
}

/** Two-option segmented control, e.g. Visible / Masqué. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="grid gap-1 rounded-xl bg-[#F3EFEC] p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          aria-pressed={option.value === value}
          className={cn(
            "min-h-10 rounded-[9px] text-[0.88rem] font-bold transition",
            option.value === value ? "bg-white text-[#1C1917] shadow-sm" : "text-[#57534E] hover:text-[#1C1917]",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Stepper({ value, onChange, min = 0 }: { value: number; onChange: (value: number) => void; min?: number }) {
  return (
    <div className="inline-flex items-center overflow-hidden rounded-xl border border-[#E2DBD6] bg-white">
      <button type="button" aria-label="Retirer un" onClick={() => onChange(Math.max(min, value - 1))} className="h-11 w-11 text-[1.2rem] font-semibold text-[#44403C] hover:bg-[#F6F1EF]">
        −
      </button>
      <input
        inputMode="numeric"
        value={value}
        onChange={(event) => onChange(Math.max(min, Number(event.target.value.replace(/\D/g, "")) || 0))}
        aria-label="Quantité"
        className="h-11 w-14 border-x border-[#E2DBD6] text-center text-[1rem] font-extrabold outline-none"
      />
      <button type="button" aria-label="Ajouter un" onClick={() => onChange(value + 1)} className="h-11 w-11 text-[1.2rem] font-semibold text-[#44403C] hover:bg-[#F6F1EF]">
        +
      </button>
    </div>
  );
}

/* ─── Floating bars ───────────────────────────────────────────────────────── */

/** Shopify-style "unsaved changes" bar pinned to the bottom of the viewport. */
export function SaveBar({
  visible,
  saving,
  onDiscard,
  onSave,
  label = "Modifications non enregistrées",
  saveLabel = "Enregistrer",
}: {
  visible: boolean;
  saving?: boolean;
  onDiscard?: () => void;
  onSave: () => void;
  label?: string;
  saveLabel?: string;
}) {
  if (!visible) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[max(12px,env(safe-area-inset-bottom))] md:left-[var(--admin-sidebar,0px)]">
      <div className="pointer-events-auto flex w-full max-w-[720px] items-center gap-2 rounded-2xl bg-[#1C1917] py-2 pl-4 pr-2 text-white shadow-[0_16px_40px_rgba(28,25,23,0.3)] animate-in fade-in slide-in-from-bottom-2">
        <span className="min-w-0 flex-1 truncate text-[0.88rem] font-semibold">{label}</span>
        {onDiscard ? (
          <button type="button" onClick={onDiscard} className="min-h-10 rounded-xl bg-white/10 px-3 text-[0.86rem] font-bold text-white hover:bg-white/20">
            Annuler
          </button>
        ) : null}
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-white px-4 text-[0.86rem] font-bold text-[#1C1917] disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {saveLabel}
        </button>
      </div>
    </div>
  );
}

/** Bar pinned to the bottom on phones (thumb zone), inline on larger screens. */
export function MobileActionBar({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-3 z-10 mt-4 flex gap-2 rounded-2xl border border-[#ECE7E3] bg-white/92 p-2 shadow-[0_12px_30px_rgba(28,25,23,0.12)] backdrop-blur md:hidden">
      {children}
    </div>
  );
}

/* ─── Panel (bottom sheet on phones, side drawer on larger screens) ───────── */

export function Panel({
  open,
  onClose,
  title,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true">
      <button type="button" aria-label="Fermer" onClick={onClose} className="absolute inset-0 bg-[#1C1917]/40 animate-in fade-in" />
      <div className="absolute inset-x-0 bottom-0 flex max-h-[92svh] flex-col rounded-t-[24px] bg-[#F6F4F2] shadow-[0_-20px_50px_rgba(0,0,0,0.18)] animate-in slide-in-from-bottom-6 md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[480px] md:rounded-none md:rounded-l-[24px] md:slide-in-from-right-6">
        <div className="flex items-center gap-2 border-b border-[#ECE7E3] px-4 py-2">
          <h2 className="min-w-0 flex-1 truncate font-[family-name:var(--font-display)] text-[1.15rem] font-semibold text-[#1C1917]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="grid h-11 w-11 place-items-center rounded-xl text-[#57534E] hover:bg-[#EFE9E5]">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4">{children}</div>
        {footer ? (
          <div className="flex gap-2 border-t border-[#ECE7E3] bg-white px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">{footer}</div>
        ) : null}
      </div>
    </div>
  );
}

/* ─── States ──────────────────────────────────────────────────────────────── */

export function Loading() {
  return (
    <div className="flex justify-center py-20">
      <Loader2 className="h-6 w-6 animate-spin text-[#A8A29E]" />
    </div>
  );
}

export function Empty({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <Card className="flex flex-col items-center px-6 py-12 text-center">
      <p className="text-[1rem] font-bold text-[#1C1917]">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-[0.88rem] text-[#78716C]">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </Card>
  );
}

/* ─── Formatting ──────────────────────────────────────────────────────────── */

export function money(value: number | string) {
  return formatMoney(Number(value));
}

export function shortDate(value: string | Date) {
  return new Date(value).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}

export function dateTime(value: string | Date) {
  return new Date(value).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
