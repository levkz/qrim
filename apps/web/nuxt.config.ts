import { defineNuxtConfig } from 'nuxt/config';

export default defineNuxtConfig({
  compatibilityDate: '2025-07-01',
  telemetry: false,
  modules: ['@nuxt/ui', '@pinia/nuxt'],
  css: ['~/assets/css/main.css'],
  typescript: {
    strict: true,
    typeCheck: false,
  },
  runtimeConfig: {
    public: {
      apiBaseUrl: process.env.NUXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080',
      enableUiPreview: process.env.NUXT_PUBLIC_ENABLE_UI_PREVIEW === 'true',
    },
  },
  routeRules: {
    '/': { ssr: true },
    '/courses/**': { ssr: true },
    '/lexicon/**': { ssr: true },
    '/app/**': { ssr: false },
  },
});
