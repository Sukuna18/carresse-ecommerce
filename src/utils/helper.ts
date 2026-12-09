import {
  errorToastStyle,
  infoToastStyle,
  successToastStyle,
} from "@/common/constants";
import { toast } from "sonner";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { formatMoney } from "@/lib/money";

export function Capitalize(text: string): string {
  if (!text) return text;
  return text.replace(/(^\s*\w|[.!?]\s*\w)/g, (match) => match.toUpperCase());
}

export const toastMessage = (
  message: string,
  type: "success" | "error" | "info"
) => {
  toast(message, {
    style:
      type === "error"
        ? errorToastStyle
        : type === "success"
        ? successToastStyle
        : infoToastStyle,
    duration: 5000,
    position: "top-right",
  });
};

export function formatPrice(price: number | string): string {
  return formatMoney(+price);
}

export const formatNumber = (value: number | null | undefined) => {
  const formatter = new Intl.NumberFormat("fr-FR");
  if (value === null || value === undefined) return "—";
  return formatter.format(value);
};

export const formatPercent = (value: number | null | undefined) => {
  const formatter = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
  if (value === null || value === undefined) return "—";
  return `${formatter.format(value)} %`;
};

export function formatDateToLong(date: string | undefined | null): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date ? new Date(date) : new Date());
}

export function formatDateToInput(date: Date | undefined | null): string {
  if (!date) return "";
  return format(date, "yyyy-MM-dd");
}

export function formatDate(date: string | Date | null): string {
  if (!date) return "";
  try {
    const parsed = typeof date === "string" ? new Date(date) : date;
    return format(parsed, "dd/MM/yyyy", { locale: fr });
  } catch {
    return "";
  }
}

export function formatDateTime(date: string | Date | null): string {
  if (!date) return "";
  try {
    const parsed = typeof date === "string" ? new Date(date) : date;
    return format(parsed, "dd/MM/yyyy HH:mm", { locale: fr });
  } catch {
    return "";
  }
}

export function getInitials(value?: string | null) {
  if (!value) return "?";
  return value
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("")
    .padEnd(1, "");
}

export function generateReference(prefix: string): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const rand = Math.floor(Math.random() * 10000).toString().padStart(4, "0");
  return `${prefix}-${year}${month}-${rand}`;
}

export function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1) + min);
}

const AVATAR_PALETTE = [
  "bg-green-100 text-green-700",
  "bg-red-100 text-red-700",
  "bg-amber-100 text-amber-700",
  "bg-emerald-100 text-emerald-700",
  "bg-teal-100 text-teal-700",
];

export function hashAvatarColor(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) & 0xff;
  return AVATAR_PALETTE[h % AVATAR_PALETTE.length];
}
