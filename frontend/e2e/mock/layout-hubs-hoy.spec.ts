import { test, expect } from "./fixtures";
import { HUB_ROUTES as ROUTES } from "./hub-data";

// Las portadas de Hoy, Progreso y Perfil caben sin scroll vertical en 375 × 667 (con la barra de
// pestañas), con datos realistas (docs/ux/estructura-app.md, regla 1). Datos inventados.
test.use({ viewport: { width: 375, height: 667 }, reducedMotion: "reduce" });

test.beforeEach(async ({ page, session }) => {
  void session;
  // Se registra después de la sesión: manda sobre los datos vacíos de fixtures.ts
  await page.route("**/api/proxy/**", (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api\/proxy\//, "");
    if (!(path in ROUTES)) return route.fallback();
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(ROUTES[path]) });
  });
});

async function noScroll(page: import("@playwright/test").Page) {
  const m = await page.evaluate(() => ({
    scroll: document.scrollingElement!.scrollHeight,
    inner: window.innerHeight,
  }));
  expect(m.scroll, `scrollHeight ${m.scroll} vs ${m.inner}`).toBeLessThanOrEqual(m.inner + 1);
}

test("Hoy cabe en 375×667 sin scroll", async ({ page }) => {
  await page.goto("/today");
  await expect(page.getByTestId("next-meal")).toContainText("Pollo con arroz");
  await expect(page.getByTestId("today-tonight")).toBeVisible();
  await expect(page.getByTestId("quick-weight")).toContainText("78,4");
  await expect(page.getByTestId("tab-bar")).toBeVisible();
  await noScroll(page);
});

test("Progreso cabe en 375×667 sin scroll", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByTestId("weight-card")).toContainText("78,4");
  await expect(page.getByTestId("zones-tile")).toBeVisible();
  await expect(page.getByTestId("load-summary")).toBeVisible();
  await noScroll(page);
});

test("Perfil cabe en 375×667 sin scroll", async ({ page }) => {
  await page.goto("/profile");
  await expect(page.getByTestId("import-hub-link")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();
  await noScroll(page);
});

test("el panel de peso de Hoy es un diálogo accesible y /today#weight lo abre", async ({ page }) => {
  await page.goto("/today");
  await page.getByTestId("quick-weight").click();
  const dialog = page.getByRole("dialog", { name: "Peso" });
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("weight-input")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await page.goto("/today#weight");
  await expect(page.getByRole("dialog", { name: "Peso" })).toBeVisible();
});

test("la barra marca Progreso en /dashboard y Hoy en /profile", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByTestId("tab-bar").getByRole("link", { name: "Progreso" })).toHaveAttribute("aria-current", "page");
  await page.goto("/profile");
  await expect(page.getByTestId("tab-bar").getByRole("link", { name: "Hoy" })).toHaveAttribute("aria-current", "page");
});
