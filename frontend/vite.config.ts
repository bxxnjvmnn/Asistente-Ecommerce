/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { BRAND, BRAND_FULL_NAME, BRAND_PAGE_TITLE } from '../shared/src/brand';

/** Título y metadatos de index.html desde la configuración de marca (shared/src/brand.ts). */
function brandHtml(): Plugin {
  const values: Record<string, string> = {
    BRAND_FULL_NAME,
    BRAND_PAGE_TITLE,
    BRAND_DESCRIPTION: BRAND.description,
    BRAND_PRIMARY: BRAND.colors.primary,
  };
  return {
    name: 'brand-html',
    transformIndexHtml: (html) => html.replace(/%(BRAND_[A-Z_]+)%/g, (m, k: string) => values[k] ?? m),
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), brandHtml()],
  server: {
    port: 5173,
    strictPort: true,
    // El frontend nunca conoce la API Key: todo pasa por el backend.
    proxy: { '/api': { target: 'http://127.0.0.1:3001', changeOrigin: false } },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/tests/setup.ts'],
    css: false,
  },
});
