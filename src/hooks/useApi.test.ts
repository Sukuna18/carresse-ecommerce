import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";

const get = vi.fn();
vi.mock("@/lib/axios/myAxios", () => ({ default: { get: (url: string) => get(url) } }));
vi.mock("@/utils/helper", () => ({ toastMessage: vi.fn() }));

const { prefetchFetch, invalidateStorefront, STOREFRONT_KEYS } = await import("./useApi");

describe("cache React Query", () => {
  beforeEach(() => get.mockReset());

  it("le préchargement remplit la même entrée que useFetch (aucun double appel)", async () => {
    get.mockResolvedValue({ data: { product: { id: 1 }, reviews: [] } });
    const qc = new QueryClient();
    await prefetchFetch(qc, "storefront-product", "/storefront/products/sac");
    // Clé identique à celle de useFetch : [clé, { url }], réponse déjà normalisée.
    const cached = qc.getQueryData<{ results: unknown[] }>(["storefront-product", { url: "/storefront/products/sac" }]);
    expect(cached?.results).toEqual([{ product: { id: 1 }, reviews: [] }]);
    // Donnée encore récente : un second préchargement ne rappelle pas le serveur.
    await prefetchFetch(qc, "storefront-product", "/storefront/products/sac");
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("après une modif admin, toute la vitrine est marquée à recharger (et rien d'autre)", async () => {
    const qc = new QueryClient();
    for (const key of STOREFRONT_KEYS) qc.setQueryData([key, { url: `/${key}` }], { results: [] });
    qc.setQueryData(["admin-orders", { url: "/orders" }], { results: [] });
    await invalidateStorefront(qc);
    for (const key of STOREFRONT_KEYS) expect(qc.getQueryState([key, { url: `/${key}` }])?.isInvalidated).toBe(true);
    expect(qc.getQueryState(["admin-orders", { url: "/orders" }])?.isInvalidated).toBe(false);
  });
});
