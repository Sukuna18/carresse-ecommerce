"use client";
import axios, { AxiosInstance } from "axios";

/**
 * Instance dédiée aux appels client (storefront).
 * Le cookie `customer_token` est envoyé automatiquement (même origine),
 * donc pas besoin d'injecter l'en-tête Authorization.
 * Contrairement à myAxios (admin), aucune redirection vers /auth/login sur 401.
 */
const customerAxios: AxiosInstance = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_BASE_URL ?? "/api",
  timeout: 30000,
  withCredentials: true,
});

export default customerAxios;
