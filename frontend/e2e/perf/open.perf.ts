import type { Page } from "@playwright/test";
import { test } from "../mock/fixtures";
import { HUB_ROUTES } from "../mock/hub-data";

/* Medición (no es una prueba que falle): cuánto tarda en verse contenido de verdad al abrir las
 * pestañas principales, con la API mockeada y con retraso.
 *
 *   pnpm build && pnpm start --port 3100            (en otra terminal)
 *   PERF_URL=http://localhost:3100 npx playwright test -c playwright.perf.config.ts
 *
 * - en frío: navegador nuevo, sin caché; cada petición a /api/proxy tarda PERF_API_MS (1 s).
 * - en caliente: la misma pestaña tras una visita (caché guardada en el móvil) y la API tardando 5 s.
 * Escribe una línea por pantalla: `perf <ruta> cold=<ms> warm=<ms>`. */

const API_MS = Number(process.env.PERF_API_MS ?? 1_000);
const SLOW_MS = 5_000;
const ROUTES = ["/today", "/training", "/nutrition", "/dashboard", "/coach"];

/** ms desde el inicio de la navegación hasta que `main` enseña contenido: sin esqueletos, sin
 * «Cargando…» ni «Despertando…», y con texto. */
async function timeToContent(page: Page, timeout: number): Promise<number> {
  const handle = await page.waitForFunction(
    () => {
      const main = document.querySelector("main");
      if (!main) return false;
      if (main.querySelector('[aria-busy="true"], .animate-pulse, .pulse')) return false;
      const text = main.innerText;
      if (/Cargando|Despertando/.test(text) || text.trim().length < 40) return false;
      return performance.now();
    },
    undefined,
    { polling: "raf", timeout },
  );
  return Math.round((await handle.jsonValue()) as number);
}

for (const path of ROUTES) {
  test(`perf ${path}`, async ({ page, session }) => {
    void session;
    test.setTimeout(60_000);
    const api = { delay: API_MS };
    await page.route("**/api/proxy/**", async (route) => {
      await new Promise((r) => setTimeout(r, api.delay));
      const p = new URL(route.request().url()).pathname.replace(/^\/api\/proxy\//, "");
      if (!(p in HUB_ROUTES)) return route.fallback();
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(HUB_ROUTES[p]) });
    });

    await page.goto(path, { waitUntil: "commit" });
    const cold = await timeToContent(page, 30_000);
    await page.waitForTimeout(2_500); // que se guarde la caché (escritura cada 1 s) y la precarga

    api.delay = SLOW_MS;
    await page.reload({ waitUntil: "commit" });
    const warm = await timeToContent(page, 30_000).catch(() => -1);
    console.log(`perf ${path} cold=${cold} warm=${warm}`);
  });
}
