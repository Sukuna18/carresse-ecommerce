"use client";
import { Loader2 } from "lucide-react";

interface Props {
  onClick: () => void;
  loading?: boolean;
  disabled?: boolean;
  label?: string;
  variant?: "solid" | "outline";
  className?: string;
}

export default function NikeAddToCartButton({
  onClick,
  loading = false,
  disabled = false,
  label = "Ajouter au panier",
  variant = "solid",
  className = "",
}: Props) {
  const base =
    "w-full rounded-full px-8 py-4 text-center text-[0.72rem] font-bold uppercase tracking-[0.2em] transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-shop-bg focus:ring-black";
  const variants = {
    solid: "bg-shop-ink text-white hover:bg-shop-accent active:scale-[0.98]",
    outline: "border border-shop-ink bg-transparent text-shop-ink hover:bg-shop-ink hover:text-white active:scale-[0.98]",
  };

  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      className={`${base} ${variants[variant]} ${disabled || loading ? "cursor-not-allowed opacity-60" : ""} ${className}`}
    >
      {loading ? (
        <span className="flex items-center justify-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Ajout…</span>
        </span>
      ) : (
        label
      )}
    </button>
  );
}