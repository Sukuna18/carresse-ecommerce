"use client";
import Cookies from "js-cookie";
import axios, {
  AxiosInstance,
  AxiosResponse,
  InternalAxiosRequestConfig,
} from "axios";
import { toastMessage } from "@/utils/helper";

const myAxios: AxiosInstance = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_BASE_URL ?? "/api",
  timeout: 30000,
});

// La session admin voyage dans le cookie httpOnly « auth_token » (même origine), jamais lue par JavaScript.
myAxios.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => config,
  (error) => Promise.reject(error),
);

myAxios.interceptors.response.use(
  (response: AxiosResponse) => response,
  (error) => {
    if (error.response) {
      const { status } = error.response;
      if (status === 401) {
        const isLoginEndpoint = error.config?.url?.includes("/auth/login");
        if (!isLoginEndpoint) {
          toastMessage("Session expirée. Veuillez vous reconnecter.", "error");
          Cookies.remove("role");
          Cookies.remove("user");
          void fetch("/api/auth/logout", { method: "POST" }).finally(() => {
            window.location.href = "/auth/login";
          });
        }
      } else if (status === 403) {
        toastMessage("Accès refusé.", "error");
      } else if (status === 404) {
        toastMessage("Ressource non trouvée.", "error");
      } else if (status === 500) {
        toastMessage("Erreur serveur, réessayez plus tard.", "error");
      }
    } else if (error.request) {
      toastMessage("Aucune réponse du serveur. Vérifiez votre connexion.", "error");
    } else {
      toastMessage("Erreur lors de la requête.", "error");
    }
    return Promise.reject(error);
  },
);

export default myAxios;
