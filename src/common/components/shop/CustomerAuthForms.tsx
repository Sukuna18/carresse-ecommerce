"use client";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import customerAxios from "@/lib/axios/customerAxios";
import { useCustomerStore, type Customer } from "@/store/useCustomerStore";
import { useFavoritesStore } from "@/store/useFavoritesStore";
import { toastMessage } from "@/utils/helper";
import { useSampleName } from "@/lib/sample-name";

const inputCls =
  "w-full rounded-md border border-stone-300 px-3.5 py-2.5 text-sm text-shop-ink focus:border-shop-accent focus:outline-none focus:ring-1 focus:ring-shop-accent transition-colors";
const labelCls = "mb-1 block text-[0.72rem] font-semibold text-stone-600";

export default function CustomerAuthForms({ onSuccess }: { onSuccess?: () => void }) {
  // Exemple de prénom / nom dans les champs vides, tiré au hasard.
  const sample = useSampleName();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [loading, setLoading] = useState(false);
  const setAuth = useCustomerStore((s) => s.setAuth);
  const loadFavorites = useFavoritesStore((s) => s.load);

  const [login, setLogin] = useState({ email: "", password: "" });
  const [reg, setReg] = useState({
    prenom: "", nom: "", telephone: "", email: "", adresse: "", ville: "Dakar", password: "",
  });

  const handleAuth = async (url: string, payload: Record<string, string>) => {
    setLoading(true);
    try {
      const res = await customerAxios.post<{ customer: Customer }>(url, payload);
      setAuth(res.data.customer);
      await loadFavorites();
      toastMessage(`Bienvenue, ${res.data.customer.prenom} !`, "success");
      onSuccess?.();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        "Une erreur est survenue";
      toastMessage(msg, "error");
    } finally {
      setLoading(false);
    }
  };

  const submitLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!login.email || !login.password) return toastMessage("Email et mot de passe requis", "error");
    handleAuth("/customer/login", login);
  };

  const submitRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reg.prenom || !reg.nom || !reg.telephone || !reg.email || !reg.password) {
      return toastMessage("Merci de remplir tous les champs obligatoires", "error");
    }
    handleAuth("/customer/register", reg);
  };

  return (
    <div>
      {/* Onglets */}
      <div className="mb-5 flex rounded-md bg-stone-100 p-1">
        <button
          onClick={() => setMode("login")}
          className={
            "flex-1 rounded py-2 text-[0.8rem] font-semibold transition-colors " +
            (mode === "login" ? "bg-white text-shop-ink shadow-sm" : "text-stone-500")
          }
        >
          Se connecter
        </button>
        <button
          onClick={() => setMode("register")}
          className={
            "flex-1 rounded py-2 text-[0.8rem] font-semibold transition-colors " +
            (mode === "register" ? "bg-white text-shop-ink shadow-sm" : "text-stone-500")
          }
        >
          Créer un compte
        </button>
      </div>

      {mode === "login" ? (
        <form onSubmit={submitLogin} className="space-y-4">
          <div>
            <label className={labelCls}>Email</label>
            <input
              className={inputCls}
              type="email"
              value={login.email}
              onChange={(e) => setLogin((s) => ({ ...s, email: e.target.value }))}
              placeholder="vous@email.com"
            />
          </div>
          <div>
            <label className={labelCls}>Mot de passe</label>
            <input
              className={inputCls}
              type="password"
              value={login.password}
              onChange={(e) => setLogin((s) => ({ ...s, password: e.target.value }))}
              placeholder="••••••••"
            />
          </div>
          <SubmitBtn loading={loading} label="Se connecter" />
        </form>
      ) : (
        <form onSubmit={submitRegister} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Prénom *</label>
              <input className={inputCls} value={reg.prenom} onChange={(e) => setReg((s) => ({ ...s, prenom: e.target.value }))} placeholder={sample.prenom} />
            </div>
            <div>
              <label className={labelCls}>Nom *</label>
              <input className={inputCls} value={reg.nom} onChange={(e) => setReg((s) => ({ ...s, nom: e.target.value }))} placeholder={sample.nom} />
            </div>
          </div>
          <div>
            <label className={labelCls}>Téléphone *</label>
            <input className={inputCls} value={reg.telephone} onChange={(e) => setReg((s) => ({ ...s, telephone: e.target.value }))} placeholder="+221 77 000 00 00" />
          </div>
          <div>
            <label className={labelCls}>Email *</label>
            <input className={inputCls} type="email" value={reg.email} onChange={(e) => setReg((s) => ({ ...s, email: e.target.value }))} placeholder="vous@email.com" />
          </div>
          <div>
            <label className={labelCls}>Adresse</label>
            <input className={inputCls} value={reg.adresse} onChange={(e) => setReg((s) => ({ ...s, adresse: e.target.value }))} placeholder="Rue 10, Cité Keur Gorgui" />
          </div>
          <div>
            <label className={labelCls}>Mot de passe * (6 caractères min.)</label>
            <input className={inputCls} type="password" value={reg.password} onChange={(e) => setReg((s) => ({ ...s, password: e.target.value }))} placeholder="••••••••" />
          </div>
          <SubmitBtn loading={loading} label="Créer mon compte" />
        </form>
      )}
    </div>
  );
}

function SubmitBtn({ loading, label }: { loading: boolean; label: string }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="flex w-full items-center justify-center gap-2 rounded-md bg-shop-accent py-2.5 text-[0.82rem] font-bold text-white transition-colors hover:bg-shop-accent-dark disabled:opacity-60"
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {label}
    </button>
  );
}
