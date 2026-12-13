import type { Metadata } from "next";
import { Suspense } from "react";
import ResetPasswordForm from "@/common/components/shop/ResetPasswordForm";

export const metadata: Metadata = {
  title: "Nouveau mot de passe",
  robots: { index: false, follow: false },
};

/** Ouverte depuis l'e-mail « Mot de passe oublié » (lien d'une heure). */
export default function NouveauMotDePassePage() {
  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:py-16">
      <div className="mb-6 text-center">
        <h1 className="text-lg font-bold text-shop-ink sm:text-xl">Nouveau mot de passe</h1>
        <p className="mt-1 text-sm text-stone-500">Choisissez un mot de passe que vous n&apos;utilisez nulle part ailleurs.</p>
      </div>
      <div className="rounded-lg border border-[#eee] bg-white p-5 shadow-sm">
        <Suspense fallback={null}>
          <ResetPasswordForm />
        </Suspense>
      </div>
    </div>
  );
}
