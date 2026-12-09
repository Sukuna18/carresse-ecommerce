import Image from "next/image";
import { siApplepay, siGooglepay, siMastercard, siStripe, siVisa, type SimpleIcon } from "simple-icons";

/** Logo officiel (tracé Simple Icons) dans sa couleur de marque. */
function BrandIcon({ icon, size = 22, color }: { icon: SimpleIcon; size?: number; color?: string }) {
  return (
    <svg role="img" aria-label={icon.title} viewBox="0 0 24 24" width={size} height={size} fill={color ?? `#${icon.hex}`}>
      <path d={icon.path} />
    </svg>
  );
}

/** Logo officiel de l'app Wave (le pingouin). */
export function WaveMark({ size = 36 }: { size?: number }) {
  return (
    <Image
      src="/assets/payments/wave.png"
      alt="Wave"
      width={size}
      height={size}
      className="block shrink-0 rounded-[22%]"
      style={{ width: size, height: size }}
    />
  );
}

/** Pastille « stripe » officielle. */
export function StripeMark({ size = 36 }: { size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-[22%]"
      style={{ width: size, height: size, background: `#${siStripe.hex}` }}
      aria-label="Stripe"
    >
      <BrandIcon icon={siStripe} size={Math.round(size * 0.58)} color="#ffffff" />
    </span>
  );
}

/** Rangée des cartes acceptées : Visa, Mastercard, Apple Pay, Google Pay. */
export function CardBrands({ size = 22 }: { size?: number }) {
  return (
    <span className="flex items-center gap-1.5">
      {[siVisa, siMastercard, siApplepay, siGooglepay].map((icon) => (
        <span key={icon.slug} className="grid place-items-center rounded-[4px] bg-white px-1 ring-1 ring-black/10" style={{ height: size }}>
          <BrandIcon icon={icon} size={size - 6} />
        </span>
      ))}
    </span>
  );
}

/** « Paiement sécurisé par stripe » (bas de la fenêtre de paiement). */
export function PoweredByStripe() {
  return (
    <span className="inline-flex items-center gap-1.5 text-[0.72rem] text-shop-muted">
      Paiement sécurisé par
      <BrandIcon icon={siStripe} size={14} />
      <span className="font-bold" style={{ color: `#${siStripe.hex}` }}>
        stripe
      </span>
    </span>
  );
}
