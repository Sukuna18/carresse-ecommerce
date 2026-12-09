import { MessageCircle, ShieldCheck, Smartphone, Truck, type LucideIcon } from "lucide-react";
import { BRAND } from "@/config/brand";
import { SHOP_WHATSAPP, shopWhatsappUrl } from "@/lib/shop-info";

const ICONS: Record<string, LucideIcon> = { truck: Truck, wallet: Smartphone, shield: ShieldCheck, chat: MessageCircle };

/** Arguments de la boutique (src/config/brand.ts → trust) ; « chat » ouvre WhatsApp. */
const ITEMS = BRAND.trust.map((item) => ({
  icon: ICONS[item.icon] ?? ShieldCheck,
  title: item.title,
  text: item.icon === "chat" ? `${item.text} ${SHOP_WHATSAPP}` : item.text,
  href: item.icon === "chat" ? shopWhatsappUrl() : undefined,
}));

export default function TrustBar() {
  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-shop-line ring-1 ring-shop-line lg:grid-cols-4">
        {ITEMS.map(({ icon: Icon, title, text, href }) => {
          const body = (
            <>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-shop-accent-soft text-shop-accent">
                <Icon size={19} strokeWidth={2} />
              </span>
              <div className="min-w-0">
                <p className="text-[0.82rem] font-bold text-shop-ink">{title}</p>
                <p className="truncate text-[0.72rem] text-shop-muted">{text}</p>
              </div>
            </>
          );
          return href ? (
            <a key={title} href={href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 bg-shop-surface px-4 py-4 transition-colors hover:bg-shop-bg">
              {body}
            </a>
          ) : (
            <div key={title} className="flex items-center gap-3 bg-shop-surface px-4 py-4">
              {body}
            </div>
          );
        })}
      </div>
    </section>
  );
}
