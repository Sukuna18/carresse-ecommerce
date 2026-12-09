"use client";

import { BRAND } from "@/config/brand";
import type { FormEvent } from "react";
import { useState } from "react";
import { useRouter } from "nextjs-toploader/app";
import { Eye, EyeOff } from "lucide-react";
import Cookies from "js-cookie";
import { useMutationApi } from "@/hooks/useApi";
import { useAuthStore, type EcomRole } from "@/store/useAuthStore";
import { getDefaultAdminPath } from "@/lib/access-control";
import { Btn, Field, TextInput } from "@/common/components/admin/kit";

interface LoginResponse {
  token: string;
  user: {
    userId: number;
    email: string;
    role: EcomRole;
    nom: string;
    prenom: string;
    token: string;
  };
}

export default function LoginPage() {
  const router = useRouter();
  const { setUser, setRole, setToken } = useAuthStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");

  const { mutate: login, isPending } = useMutationApi<LoginResponse, { email: string; password: string }>("/auth/login", "POST", {
    onSuccess: (data) => {
      setToken(data.token);
      setRole(data.user.role);
      setUser(data.user);
      Cookies.set("role", data.user.role, { expires: 7, path: "/" });
      router.push(getDefaultAdminPath(data.user.role));
    },
    onError: (err) => {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(message ?? "Identifiants invalides");
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    login({ email: email.trim(), password });
  }

  return (
    <div className="flex min-h-svh w-full flex-col items-center justify-center bg-[#F6F4F2] px-4 py-10 font-[family-name:var(--font-body)]">
      <div className="w-full max-w-[400px]">
        <div className="mb-7 flex flex-col items-center text-center">
          <span className="grid h-14 w-14 place-items-center rounded-[16px] bg-[#1C1917] font-[family-name:var(--font-display)] text-[1.3rem] font-extrabold text-white shadow-[0_12px_28px_rgba(28,25,23,0.25)]">
            {BRAND.monogram}{BRAND.wordmarkDot && <span className="text-shop-accent">.</span>}
          </span>
          <p className="mt-4 font-[family-name:var(--font-display)] text-[1.5rem] font-bold leading-tight text-[#1C1917]">
            {BRAND.wordmark}{BRAND.wordmarkDot && <span className="text-shop-accent">.</span>}
          </p>
          <p className="mt-0.5 text-[0.88rem] text-[#78716C]">Espace boutique</p>
        </div>

        <div className="rounded-[22px] border border-[#ECE7E3] bg-white p-5 shadow-[0_20px_50px_rgba(28,25,23,0.06)] sm:p-7">
          <h1 className="font-[family-name:var(--font-display)] text-[1.35rem] font-semibold text-[#1C1917]">Connexion</h1>
          <p className="mt-1 text-[0.86rem] text-[#78716C]">Connectez-vous pour gérer votre boutique.</p>

          <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
            <Field label="Adresse email">
              <TextInput
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                autoCapitalize="none"
                inputMode="email"
                placeholder="admin@exemple.com"
                className="min-h-12"
              />
            </Field>

            <Field label="Mot de passe">
              <div className="relative">
                <TextInput
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  className="min-h-12 pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  className="absolute right-0.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-xl text-[#A8A29E] transition hover:text-[#1C1917]"
                >
                  {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                </button>
              </div>
            </Field>

            {error ? (
              <p role="alert" className="rounded-xl bg-[#FEF2F2] px-3.5 py-2.5 text-[0.84rem] font-semibold text-[#991B1B]">
                {error}
              </p>
            ) : null}

            <Btn type="submit" variant="primary" block loading={isPending} disabled={!email || !password} className="mt-1 min-h-12 text-[0.95rem]">
              {isPending ? "Connexion…" : "Se connecter"}
            </Btn>
          </form>
        </div>

        <p className="mt-6 text-center text-[0.78rem] text-[#A8A29E]">Accès réservé à l&apos;équipe de la boutique</p>
      </div>
    </div>
  );
}
