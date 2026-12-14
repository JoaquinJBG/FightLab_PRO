import { test as base, expect, type Page } from "@playwright/test";
import { loginAsTestUser } from "./fixtures";

// Prueba en el móvil real (Android Chrome, ~412 px) de staging: la hoja de «Evidencia moderada» se
// abría dentro de la tarjeta de Hoy (un `.glass` con backdrop-filter es bloque contenedor de los
// `position: fixed`), transparente y con «Cerrar» fuera de la pantalla. Datos inventados.

const test = base;
test.use({ viewport: { width: 390, height: 740 } });

const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });

const KCAL_RULE = "nutrition/trained-clients-cunningham-or-ten-haaf";
const RULE = (key: string, title: string, grade = "moderate") => ({ key, title, grade });
const TARGETS = {
  blocked: null, goal: "maintenance", kcal: 2600, maintenance_kcal: 2600, deficit_kcal: 0, in_deficit: false, deficit_blocked: false, clamped: false,
  macros: { protein_g: 112, fat_g: 80.2, fat_min_g: 64.1, carbs_g: 355, fibre_g: 25, protein_g_per_kg: 1.6 },
  equation: { code: "ten_haaf", rmr_kcal: 1881.2, ffm_kg: null, pal: 1.675, activity_level: "desk_training", rule_key: KCAL_RULE },
  rules: {
    kcal: [RULE(KCAL_RULE, "Trained clients")],
    protein_g: [RULE("nutrition/daily-protein-target-for-people-who-lift", "Protein")],
    fat_g: [RULE("nutrition/minimum-dietary-fat", "Fat")],
    fibre_g: [RULE("nutrition/dietary-fibre", "Fibre", "strong")],
  },
  reasons: [],
  weight: { kg: 70, date: "2026-11-20", stale_days: 3 },
  engine: { sha: "69e5537", knowledge_checked_on: "2026-11-01" },
};

// Una regla larga: la hoja necesita su propio scroll y «Cerrar» debe seguir a la vista.
const LONG = "Texto de la regla de prueba con bastante detalle para ocupar varias líneas en un móvil. ".repeat(6);
const RULE_DETAIL = {
  key: KCAL_RULE,
  heading: "Trained clients: Cunningham or ten Haaf",
  section: "Estimating energy needs",
  grade: "moderate",
  rule_text: LONG,
  applies_to: LONG,
  conflicts: LONG,
  translation: null,
  sources: Array.from({ length: 8 }, (_, i) => ({
    sid: `S${900 + i}`, citation: `Autor ${i} et al. 2020. Un estudio de prueba con un título largo.`, type: "RCT", doi: "", url: `https://example.org/s${i}`,
  })),
};

async function setup(page: Page) {
  await loginAsTestUser(page);
  await page.route("**/api/proxy/coach/targets*", (route) => route.fulfill(json(TARGETS)));
  await page.route("**/api/proxy/knowledge/rules/**", (route) => route.fulfill(json(RULE_DETAIL)));
}

test("la hoja de evidencia de Nutrición se ve entera, opaca, y se cierra con «Cerrar»", async ({ page }) => {
  await setup(page);
  await page.goto("/nutrition");
  const chip = page.getByTestId("kcal-rule").getByTestId("evidence-chip");
  await expect(chip).toHaveText("Evidencia moderada");
  await chip.click();

  const sheet = page.getByTestId("evidence-sheet");
  await expect(sheet).toBeVisible();
  await expect(sheet.getByTestId("rule-text")).toBeVisible();
  // Fuera de la tarjeta (portal a body) y con superficie opaca
  expect(await sheet.evaluate((el) => !!el.closest(".glass"))).toBe(false);
  const bg = await sheet.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg).toMatch(/^rgb\(/); // rgb(...) sin canal alfa: opaca

  // Dentro de la pantalla y por encima de la barra de pestañas; «Cerrar» siempre a la vista
  const vw = page.viewportSize()!;
  const box = (await sheet.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(vw.height + 1);
  const close = page.getByTestId("evidence-close");
  await expect(close).toBeInViewport();
  const cbox = (await close.boundingBox())!;
  expect(cbox.y).toBeGreaterThanOrEqual(0);
  expect(cbox.y + cbox.height).toBeLessThanOrEqual(vw.height);
  // Lo que está encima del botón es el propio botón (ni la barra de pestañas ni la tarjeta)
  const onTop = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("[data-testid]")?.getAttribute("data-testid"), [cbox.x + cbox.width / 2, cbox.y + cbox.height / 2]);
  expect(onTop).toBe("evidence-close");

  // Al desplazar el contenido de la hoja, «Cerrar» no se mueve
  await sheet.locator("ul").last().scrollIntoViewIfNeeded();
  await expect(close).toBeInViewport();

  await close.click();
  await expect(sheet).toBeHidden();
  await expect(page.getByTestId("kcal-today")).toBeVisible();
});

test("la hoja de evidencia se cierra también con Escape y tocando fuera", async ({ page }) => {
  await setup(page);
  await page.goto("/nutrition");
  const chip = page.getByTestId("kcal-rule").getByTestId("evidence-chip");
  await chip.click();
  await expect(page.getByTestId("evidence-sheet")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("evidence-sheet")).toBeHidden();
  await chip.click();
  await expect(page.getByTestId("evidence-sheet")).toBeVisible();
  await page.mouse.click(195, 20); // el fondo oscuro, por encima de la hoja
  await expect(page.getByTestId("evidence-sheet")).toBeHidden();
});

test("los macros de Nutrición van alineados: las tres barras a la misma altura", async ({ page }) => {
  await setup(page);
  await page.goto("/nutrition");
  await expect(page.getByTestId("macros")).toContainText("0/80 g");
  const bars = page.getByTestId("macro-bar");
  await expect(bars).toHaveCount(3);
  const ys = await Promise.all([0, 1, 2].map(async (i) => (await bars.nth(i).boundingBox())!.y));
  expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(1);
  // Los accesos de abajo no cortan el texto con «…»
  for (const id of ["menu-card", "weigh-card"]) {
    const clipped = await page.getByTestId(id).evaluate((el) =>
      Array.from(el.querySelectorAll("span.block")).some((s) => s.scrollWidth > s.clientWidth + 1 || s.scrollHeight > s.clientHeight + 1));
    expect(clipped, id).toBe(false);
  }
});

test("al llegar los objetivos, la cabecera de Nutrición no se va de la pantalla", async ({ page }) => {
  await loginAsTestUser(page);
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => { release = r; });
  await page.route("**/api/proxy/coach/targets*", async (route) => {
    await gate;
    await route.fulfill(json(TARGETS));
  });
  await page.goto("/nutrition");
  await expect(page.getByTestId("targets-loading")).toBeVisible();
  const before = await page.evaluate(() => window.scrollY);
  release();
  await expect(page.getByTestId("kcal-today")).toContainText("/ 2600 kcal");
  await expect(page.getByTestId("targets-loading")).toBeHidden();
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
});
