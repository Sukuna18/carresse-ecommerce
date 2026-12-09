import ShopHeader from "@/common/components/shop/ShopHeader";
import ShopFooter from "@/common/components/shop/ShopFooter";
import InstallPrompt from "@/common/components/shop/InstallPrompt";
import ScrollToTop from "@/common/components/layout/ScrollToTop";

export default function ShopLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="min-h-screen bg-shop-bg font-sans text-shop-ink">
      <ScrollToTop />
      <ShopHeader />
      {children}
      <ShopFooter />
      <InstallPrompt />
    </div>
  );
}
