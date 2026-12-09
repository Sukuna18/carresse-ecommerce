"use client";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/**
 * Cache React Query partagé par toute l'app :
 *  - une donnée lue est réutilisée sans nouvel appel pendant 1 min (les hooks
 *    useFetch/useFetchOne gardent 5 min) ;
 *  - gardée 30 min en mémoire : revenir sur une page est instantané ;
 *  - rechargée en arrière-plan au retour sur l'onglet/l'app si elle est périmée ;
 *  - les mutations invalident les clés concernées (commandes, lots, clients…).
 */
export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60 * 1000,
        gcTime: 30 * 60 * 1000,
        retry: 1,
        refetchOnWindowFocus: true,
      },
      mutations: { retry: 0 },
    },
  });
}

export default function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(makeQueryClient);
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
