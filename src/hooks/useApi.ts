import myAxios from "@/lib/axios/myAxios";
import { toastMessage } from "@/utils/helper";
import {
  useQuery,
  useMutation,
  UseMutationOptions,
} from "@tanstack/react-query";
import { AxiosError } from "axios";

export interface Response<T> {
  total_elements: number;
  total_pages: number;
  has_next: boolean;
  page_number: number;
  page_size: number;
  results: T[];
}

function normalizeResponse<T>(raw: unknown): Response<T> {
  const r = raw as Record<string, unknown>;
  if (r && Array.isArray(r.results)) {
    const results = r.results as T[];
    const totalElements =
      typeof r.total_elements === "number"
        ? r.total_elements
        : results.length;
    const pageSize =
      typeof r.page_size === "number" ? r.page_size : results.length;
    const pageNumber =
      typeof r.page_number === "number" ? r.page_number : 1;
    const totalPages =
      typeof r.total_pages === "number"
        ? r.total_pages
        : pageSize > 0
        ? Math.ceil(totalElements / pageSize)
        : 1;
    const hasNext =
      typeof r.has_next === "boolean" ? r.has_next : false;
    return { total_elements: totalElements, total_pages: totalPages, has_next: hasNext, page_number: pageNumber, page_size: pageSize, results };
  }

  if (Array.isArray(raw)) {
    const results = raw as T[];
    const length = results.length;
    if (length === 0) return { total_elements: 0, total_pages: 0, has_next: false, page_number: 1, page_size: 0, results: [] };
    return { total_elements: length, total_pages: 1, has_next: false, page_number: 1, page_size: length, results };
  }

  const results = [raw as T];
  return { total_elements: results.length, total_pages: 1, has_next: false, page_number: 1, page_size: results.length, results };
}

export function useFetch<T>(key: string, url: string, enabled = true) {
  return useQuery<Response<T>>({
    queryKey: [key, { url }],
    queryFn: async () => {
      const response = await myAxios.get(url);
      return normalizeResponse<T>(response.data);
    },
    enabled,
    staleTime: 1000 * 60 * 5,
    retry: 2,
  });
}

export function useFetchOne<T>(key: string, url: string | null, enabled = true) {
  return useQuery<T>({
    queryKey: [key, url],
    queryFn: async () => {
      if (!url) return null as T;
      const response = await myAxios.get(url);
      const raw = response.data;
      if (raw && typeof raw === "object" && "results" in raw) {
        const results = (raw as { results: unknown }).results;
        if (Array.isArray(results)) return (results[0] ?? null) as T;
        return results as T;
      }
      return raw as T;
    },
    enabled: enabled && !!url,
    staleTime: 1000 * 60 * 5,
    retry: 2,
  });
}

type MutationRequestResolver<V> =
  | string
  | ((data: V) => string | { url: string; data?: unknown });

export function useMutationApi<T, V>(
  url: MutationRequestResolver<V>,
  method: "POST" | "PUT" | "DELETE" | "PATCH",
  options?: UseMutationOptions<T, unknown, V>
) {
  return useMutation<T, unknown, V>({
    mutationFn: async (data: V) => {
      let resolvedUrl: string;
      let payload: unknown = data;
      if (typeof url === "function") {
        const result = url(data);
        if (typeof result === "string") {
          resolvedUrl = result;
        } else {
          resolvedUrl = result.url;
          payload = result.data ?? data;
        }
      } else {
        resolvedUrl = url;
      }
      const response = await myAxios.request<T>({ url: resolvedUrl, method, data: payload });
      return response.data;
    },
    onError: (error) => {
      try {
        const err = error as AxiosError;
        const raw = err.response?.data ?? JSON.parse(err.request.response);
        const errorMessages = formatErrorMessages(raw);
        toastMessage(errorMessages || "Une erreur est survenue", "error");
      } catch {
        toastMessage("Une erreur est survenue", "error");
      }
    },
    ...options,
  });
}

function formatErrorMessages(errorObj: unknown, prefix = ""): string {
  if (!errorObj || typeof errorObj !== "object") return "";
  if ("message" in errorObj && typeof errorObj.message === "string") return errorObj.message;
  return Object.entries(errorObj)
    .map(([key, value]) => {
      const newPrefix = prefix ? `${prefix} > ${key}` : key;
      if (typeof value === "string") return `${newPrefix}: ${value}`;
      else if (Array.isArray(value)) return `${newPrefix}: ${value.join(", ")}`;
      else if (typeof value === "object") return formatErrorMessages(value, newPrefix);
      return "";
    })
    .filter(Boolean)
    .join("\n");
}
