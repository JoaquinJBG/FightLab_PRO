import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import { HUB_ROUTES } from "./hub-data";

// Apertura rápida: con los datos guardados en el móvil (IndexedDB, lib/query-persist.ts), las
// pantallas se pintan al momento aunque la API tarde 5 s (Render y Neon despertando), y se
// refrescan por detrás. Al cerrar sesión o con otra cuenta, lo guardado no se enseña.
test.use({ reducedMotion: "reduce" });

const SLOW_API_MS = 5_000;
// Desde que llega el HTML hasta ver los datos (lo que hace la app en el móvil): < 1 s contra el
// build (CI). Con `next dev` cada carga compila y va más lenta. El HTML lo sirve el servidor de
// pruebas, que con toda la batería en paralelo va cargado: ese tramo solo se acota (lejos de los
// 5 s de la API, prueba de que no se la espera).
const LIMIT_MS = process.env.CI ? 1_000 : 2_500;
const TOTAL_LIMIT_MS = 3_000;

/** La caché guardada en el móvil (sin crear la base si aún no existe: idb-keyval la crea con su almacén). */
function storedCache(page: Page) {
  return page.evaluate(async () => {
    const dbs = await indexedDB.databases();
    if (!dbs.some((d) => d.name === "flp-cache")) return null;
    return new Promise<string | null>((resolve) => {
      const open = indexedDB.open("flp-cache");
      open.onerror = () => resolve(null);
      open.onsuccess = () => {
        const db = open.result;
        if (!db.objectStoreNames.contains("react-query")) return resolve(null);
        const get = db.transaction("react-query").objectStore("react-query").get("flp-rq");
        get.onsuccess = () => resolve((get.result as string | undefined) ?? null);
        get.onerror = () => resolve(null);
      };
    });
  });
}

test.describe("apertura rápida con la caché del móvil", () => {
  const api = { delay: 0 };

  test.beforeEach(async ({ page, session }) => {
    void session;
    api.delay = 0;
    // Se registra después de la sesión: manda sobre los datos vacíos de fixtures.ts
    await page.route("**/api/proxy/**", async (route) => {
      if (api.delay) await new Promise((r) => setTimeout(r, api.delay));
      const path = new URL(route.request().url()).pathname.replace(/^\/api\/proxy\//, "");
      if (!(path in HUB_ROUTES)) return route.fallback();
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(HUB_ROUTES[path]) });
    });
  });

  // [pantalla, lo que se espera ver, texto, lo que tiene que estar ya guardado]
  for (const [path, testId, text, saved] of [
    ["/today", "next-meal", "Pollo con arroz", "Pollo con arroz"],
    ["/dashboard", "weight-card", "78,4", "\"biometrics\""],
  ] as const) {
    test(`${path} se pinta desde la caché en < 1 s con la API tardando 5 s`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByTestId(testId)).toContainText(text);
      await expect.poll(() => storedCache(page), { timeout: 5_000 }).toContain(saved);

      api.delay = SLOW_API_MS;
      await page.reload({ waitUntil: "commit" });
      const timing = await page.waitForFunction(
        ([id, want]) => {
          const el = document.querySelector(`[data-testid="${id}"]`);
          if (!el?.textContent?.includes(want)) return false;
          const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
          return { total: performance.now(), client: performance.now() - nav.responseEnd };
        },
        [testId, text] as const,
        { polling: "raf", timeout: SLOW_API_MS - 1_000 },
      );
      const { total, client } = (await timing.jsonValue()) as { total: number; client: number };
      test.info().annotations.push({ type: "time-to-content", description: `${path}: total ${Math.round(total)} ms, tras el HTML ${Math.round(client)} ms` });
      expect(client).toBeLessThan(LIMIT_MS);
      expect(total).toBeLessThan(TOTAL_LIMIT_MS);
      await expect(page.getByText("Despertando el servidor…")).toBeHidden();
    });
  }

  test("cerrar sesión borra la caché guardada", async ({ page }) => {
    await page.goto("/today");
    await expect(page.getByTestId("next-meal")).toContainText("Pollo con arroz");
    await expect.poll(() => storedCache(page), { timeout: 5_000 }).toContain("Pollo");
    await page.goto("/profile");
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect(await storedCache(page)).toBeNull();
  });

  test("con otra cuenta en el móvil, lo guardado de la anterior no se enseña", async ({ page }) => {
    await page.goto("/today");
    await expect(page.getByTestId("next-meal")).toContainText("Pollo con arroz");
    await expect.poll(() => storedCache(page), { timeout: 5_000 }).toContain("Pollo");
    // Al entrar otra cuenta, claimDeviceOwner deja el móvil a su nombre
    await page.evaluate(() => localStorage.setItem("flp_owner_uid", "2"));
    api.delay = SLOW_API_MS;
    await page.reload({ waitUntil: "commit" });
    await page.waitForTimeout(1_500);
    await expect(page.getByTestId("next-meal")).toBeHidden();
  });
});
