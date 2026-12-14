import { defineConfig } from "@playwright/test";

// Medición de la apertura (e2e/perf/open.perf.ts) contra un servidor ya arrancado: PERF_URL.
// No va en la CI: los tiempos dependen de la máquina.
export default defineConfig({
  testDir: "./e2e/perf",
  testMatch: /.*\.perf\.ts$/,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: process.env.PERF_URL ?? "http://localhost:3100",
    hasTouch: true,
    isMobile: true,
    locale: "es-ES",
    viewport: { width: 390, height: 740 },
    reducedMotion: "reduce",
  },
});
