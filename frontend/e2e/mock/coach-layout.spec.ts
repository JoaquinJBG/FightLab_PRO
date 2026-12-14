import { test, expect } from "./fixtures";
import type { Locator, Page } from "@playwright/test";

// Prueba en un móvil real (Honor, Chrome, ~412 px): en el Coach el campo del chat y «Enviar» se
// quedaban debajo de la barra de pestañas sin poder bajar más, y el titular «coach» pisaba los
// botones de la IA. Datos inventados.
test.use({ viewport: { width: 390, height: 844 } });

async function box(l: Locator) {
  const b = await l.boundingBox();
  expect(b).not.toBeNull();
  return b!;
}

async function scrollToBottom(page: Page) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  // La barra mide su altura con un ResizeObserver: se espera a que la página termine de moverse
  await page.waitForTimeout(150);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
}

/** Lo último de la pantalla, del todo visible y por encima de la barra de pestañas. */
async function expectAboveTabBar(page: Page, ...items: Locator[]) {
  const bar = await box(page.getByTestId("tab-bar").locator("> div"));
  for (const item of items) {
    await expect(item).toBeInViewport({ ratio: 1 });
    const b = await box(item);
    expect(b.y + b.height).toBeLessThanOrEqual(bar.y);
  }
}

const overlap = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test("Coach: al bajar del todo, el campo del chat y «Enviar» quedan por encima de la barra", async ({ page, session }) => {
  void session;
  await page.goto("/coach");
  await expect(page.getByTestId("coach-chat")).toBeVisible();
  await scrollToBottom(page);
  await expectAboveTabBar(page, page.getByPlaceholder("Pregunta a tu coach…"), page.getByRole("button", { name: "Enviar" }));
  await expect(page.getByTestId("coach-chat")).toHaveAttribute("data-expanded", "false");
});

test("Coach: también con la barra más alta (Android con navegación por gestos)", async ({ page, session }) => {
  void session;
  await page.goto("/coach");
  await expect(page.getByTestId("coach-chat")).toBeVisible();
  // Lo que suma Chrome con viewport-fit=cover: el margen de la barra de gestos bajo la de pestañas
  await page.addStyleTag({ content: '[data-testid="tab-bar"] > div { padding-bottom: 48px !important; }' });
  await scrollToBottom(page);
  await expectAboveTabBar(page, page.getByPlaceholder("Pregunta a tu coach…"), page.getByRole("button", { name: "Enviar" }));
});

test("Coach: el titular no pisa los accesos a la IA", async ({ page, session }) => {
  void session;
  await page.goto("/coach");
  const title = page.getByTestId("coach-title");
  const menuAi = page.getByTestId("coach-menu-ai-link");
  const myAi = page.getByTestId("coach-my-ai-link");
  await expect(title).toBeVisible();
  const t = await box(title);
  for (const link of [menuAi, myAi]) {
    await expect(link).toBeVisible();
    const b = await box(link);
    expect(overlap(t, b)).toBe(false);
    // Cada acceso en una sola línea, dentro de la pantalla
    expect(b.height).toBeLessThan(40);
    expect(b.x + b.width).toBeLessThanOrEqual(390);
  }
  expect(overlap(await box(menuAi), await box(myAi))).toBe(false);
});

test("Progreso: «Registrar medición» se alcanza por encima de la barra", async ({ page, session }) => {
  void session;
  await page.goto("/dashboard");
  const cta = page.getByRole("link", { name: /Registrar medición/ });
  await expect(cta).toBeVisible();
  await scrollToBottom(page);
  await expectAboveTabBar(page, cta);
});
