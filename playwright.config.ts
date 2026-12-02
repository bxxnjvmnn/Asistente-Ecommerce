import { defineConfig, devices } from '@playwright/test';

/**
 * Pruebas end-to-end con el Google Chrome instalado en el equipo (channel: 'chrome'),
 * sin descargar navegadores. Levanta frontend y backend en modo demostración.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    channel: 'chrome',
    locale: 'es-CL',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
    { name: 'celular', use: { ...devices['Pixel 7'], channel: 'chrome' }, testMatch: /responsive/ },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 60_000,
    env: { DEMO_MODE: 'true' },
  },
});
