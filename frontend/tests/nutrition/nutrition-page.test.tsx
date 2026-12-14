import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import NutritionPage from "@/app/(shell)/nutrition/page";
import WeighInPage from "@/app/(shell)/nutrition/weigh-in/page";
import { PROFILE, SAFETY, TARGETS, WEIGH_IN, CATALOGS, mockApi, renderApp, type Routes } from "../support/app";

const base = (extra: Routes = {}): Routes => ({
  "/api/proxy/me/profile": { body: PROFILE },
  "/api/proxy/coach/safety": { body: SAFETY },
  "/api/proxy/coach/targets": { body: TARGETS },
  "/api/proxy/coach/weigh-in": { body: WEIGH_IN },
  ...extra,
});

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe.each([
  ["es", CATALOGS.es.nutrition],
  ["en", CATALOGS.en.nutrition],
] as const)("Nutrición con los objetivos del servidor (%s)", (locale, cat) => {
  it("muestra las kcal y los macros que da la API, sin calcular nada en el cliente", async () => {
    mockApi(base());
    renderApp(<NutritionPage />, locale);
    expect(await screen.findByText(/\/ 2600 kcal/)).toBeTruthy();
    const macros = screen.getByTestId("macros");
    expect(macros.textContent).toContain("0/112 g"); // proteína, redondeada de 112
    expect(macros.textContent).toContain("0/373 g"); // carbos de 372,5
    expect(macros.textContent).toContain("0/72 g");
    expect(screen.getByText(cat.fibreLine.replace("{grams}", "25"))).toBeTruthy();
  });

  it("las tres columnas de macros tienen la misma forma: nombre, cifra y barra", async () => {
    mockApi(base());
    renderApp(<NutritionPage />, locale);
    await screen.findByText(/\/ 2600 kcal/);
    const cols = within(screen.getByTestId("macros")).getAllByTestId("macro-col");
    expect(cols).toHaveLength(3);
    for (const c of cols) {
      expect(Array.from(c.children).map((x) => x.tagName)).toEqual(["P", "P", "DIV"]);
      expect(c.children[1].className).toContain("whitespace-nowrap");
    }
  });

  it("«Calculando…» va dentro de la tarjeta de hoy y deja su hueco a la fibra (sin salto)", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const routes = base();
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input).split("?")[0];
      if (url === "/api/proxy/coach/targets") await gate;
      const r = routes[url];
      const body = r && typeof r !== "function" ? r.body : {};
      return { ok: !!r, status: r ? 200 : 404, json: async () => body ?? {} } as Response;
    }));
    renderApp(<NutritionPage />, locale);
    const loading = await screen.findByTestId("targets-loading");
    const card = screen.getByTestId("macros").parentElement!;
    expect(card.contains(loading)).toBe(true);
    release();
    await screen.findByText(/\/ 2600 kcal/);
    expect(screen.queryByTestId("targets-loading")).toBeNull();
    expect(card.textContent).toContain(cat.fibreLine.replace("{grams}", "25"));
  });

  it("los textos de las tarjetas de acceso no se cortan con «…»", async () => {
    mockApi(base());
    renderApp(<NutritionPage />, locale);
    await screen.findByText(/\/ 2600 kcal/);
    for (const id of ["menu-card", "weigh-card"]) {
      expect(screen.getByTestId(id).querySelector(".truncate")).toBeNull();
    }
  });

  it("F19: todos los botones tienen nombre accesible", async () => {
    mockApi(base());
    const { container } = renderApp(<NutritionPage />, locale);
    await screen.findByText(/\/ 2600 kcal/);
    const name = (b: Element) => (b.getAttribute("aria-label") || b.getAttribute("title") || b.textContent || "").trim();
    const unnamed = Array.from(container.querySelectorAll("button")).filter((b) => !name(b)).map((b) => b.outerHTML.slice(0, 160));
    expect(unnamed).toEqual([]);
  });

  it("el objetivo (ahora en Objetivo y pesaje) anuncia el elegido con aria-pressed", async () => {
    mockApi(base());
    renderApp(<WeighInPage />, locale);
    await screen.findByTestId("goal-block");
    const pressed = ["perder", "mantener", "ganar"].map((g) => screen.queryByTestId(`goal-${g}`)?.getAttribute("aria-pressed"));
    expect(pressed.filter((p) => p === "true")).toHaveLength(1);
  });

  it("la portada ya no lleva el selector de objetivo: sale en Objetivo y pesaje", async () => {
    mockApi(base());
    renderApp(<NutritionPage />, locale);
    await screen.findByText(/\/ 2600 kcal/);
    expect(screen.queryByTestId("goal-block")).toBeNull();
    expect(screen.queryByTestId("targets-details")).toBeNull();
    expect(screen.getByTestId("weigh-card").getAttribute("href")).toBe("/nutrition/weigh-in");
    expect(screen.getByTestId("menu-card").getAttribute("href")).toBe("/nutrition/menu");
  });

  it("la portada lleva el chip de las kcal; las reglas de proteína, grasa y fibra, en Objetivo y pesaje", async () => {
    mockApi(base());
    renderApp(<NutritionPage />, locale);
    await screen.findByText(/\/ 2600 kcal/);
    expect(within(screen.getByTestId("kcal-rule")).getByTestId("evidence-chip").getAttribute("data-grade")).toBe("moderate");
    expect(within(screen.getByTestId("macros")).queryAllByTestId("evidence-chip")).toHaveLength(0); // compacta
    cleanup();
    mockApi(base());
    renderApp(<WeighInPage />, locale);
    const details = await screen.findByTestId("targets-details");
    const grades = within(details).getAllByTestId("evidence-chip").map((c) => c.getAttribute("data-grade"));
    expect(grades.length).toBeGreaterThanOrEqual(5); // kcal (2), proteína, grasa y fibra
    expect(grades).toContain("strong"); // fibra
  });

  it("dice qué ecuación se ha usado y por qué, con la regla", async () => {
    mockApi(base());
    renderApp(<WeighInPage />, locale);
    const details = await screen.findByTestId("targets-details");
    expect(within(details).getByTestId("targets-equation").getAttribute("data-equation")).toBe("ten_haaf");
    expect(details.textContent).toContain(cat.details.equations.ten_haaf);
    const reason = within(details).getByTestId("targets-reason");
    expect(reason.getAttribute("data-code")).toBe("rmr_ten_haaf");
    expect(within(reason).getByTestId("evidence-chip").getAttribute("data-variant")).toBe("evidence");
  });
});

describe("bloqueos del servidor en Nutrición (spec §8.3)", () => {
  it("con no_deficit, Perder queda bloqueado y se explica el motivo con la línea de derivación", async () => {
    const reasons = [
      {
        code: "eating_disorder_screen", rule_key: "recovery-habits/x", grade: "moderate", params: {},
        text: "cribado positivo", professional: "médico de cabecera", severity: "refer" as const,
      },
    ];
    mockApi(
      base({
        "/api/proxy/coach/safety": {
          body: { ...SAFETY, refer_gp: true, deferral_line: "LÍNEA DE DERIVACIÓN", flags: { no_deficit: true, no_weight_targets: true } },
        },
        "/api/proxy/coach/targets": { body: { ...TARGETS, goal: "fat_loss", deficit_blocked: true, reasons } },
        "/api/proxy/coach/weigh-in": { body: { ...WEIGH_IN, blocked: true, deficit_blocked: true } },
        "/api/proxy/me/profile": { body: { ...PROFILE, goal: "fat_loss" } },
      }),
    );
    renderApp(<NutritionPage />);
    const blocked = await screen.findByTestId("deficit-blocked");
    expect(within(blocked).getByTestId("safety-reason").getAttribute("data-code")).toBe("eating_disorder_screen");
    expect(within(blocked).getByTestId("safety-footer").textContent).toBe("LÍNEA DE DERIVACIÓN");
    expect(screen.queryByTestId("goal-perder")).toBeNull(); // el selector vive en Objetivo y pesaje
  });

  it("con no_deficit y sin pesaje, el selector de Objetivo y pesaje deja Perder y Ganar bloqueados", async () => {
    mockApi(
      base({
        "/api/proxy/coach/safety": { body: { ...SAFETY, flags: { no_deficit: true, no_weight_targets: true } } },
        "/api/proxy/coach/targets": { body: { ...TARGETS, goal: "fat_loss", deficit_blocked: true } },
        "/api/proxy/coach/weigh-in": { body: { ...WEIGH_IN, blocked: true, deficit_blocked: true } },
        "/api/proxy/me/profile": { body: { ...PROFILE, goal: "fat_loss" } },
      }),
    );
    renderApp(<WeighInPage />);
    await screen.findByTestId("goal-block");
    await waitFor(() => expect((screen.getByTestId("goal-perder") as HTMLButtonElement).disabled).toBe(true));
    expect((screen.getByTestId("goal-ganar") as HTMLButtonElement).disabled).toBe(true); // no_weight_targets
    expect((screen.getByTestId("goal-mantener") as HTMLButtonElement).disabled).toBe(false);
  });

  it("con no_weight_targets no se ve nada de pesaje (ni sus datos ni el aviso de peso antiguo)", async () => {
    mockApi(
      base({
        "/api/proxy/coach/targets": { body: { ...TARGETS, weight: { kg: 70, date: "2026-08-01", stale_days: 90 } } },
        "/api/proxy/coach/weigh-in": { body: { ...WEIGH_IN, blocked: true } },
      }),
    );
    renderApp(<NutritionPage />);
    await screen.findByText(/\/ 2600 kcal/);
    // El acceso a Objetivo y pesaje sigue (ahí está el objetivo), pero sin datos de pesaje
    expect(screen.getByTestId("weigh-card").textContent).not.toMatch(/kg|Pesaje en/);
    expect(screen.queryByTestId("stale-weight")).toBeNull();
  });

  it("con el pesaje disponible muestra la tarjeta con el objetivo y los kg actuales", async () => {
    mockApi(
      base({
        "/api/proxy/coach/weigh-in": { body: { ...WEIGH_IN, goal_weight_kg: 68.5, days_left: 14, current_kg: 70 } },
      }),
    );
    renderApp(<NutritionPage />);
    const card = await screen.findByTestId("weigh-card");
    await waitFor(() => expect(card.textContent).toContain("68,5 kg · ahora 70 kg"));
  });

  it("con el déficit bloqueado la tarjeta de pesaje no da la distancia: solo la cuenta atrás", async () => {
    mockApi(
      base({
        "/api/proxy/coach/weigh-in": { body: { ...WEIGH_IN, deficit_blocked: true, goal_weight_kg: 72, days_left: 3 } },
      }),
    );
    renderApp(<NutritionPage />);
    const card = await screen.findByTestId("weigh-card");
    await waitFor(() => expect(card.textContent).toContain("Pesaje en 3 días"));
    expect(card.textContent).not.toContain("ahora");
  });

  it("un peso de hace 14 días o más avisa de que se actualice", async () => {
    mockApi(base({ "/api/proxy/coach/targets": { body: { ...TARGETS, weight: { kg: 70, date: "2026-10-01", stale_days: 20 } } } }));
    renderApp(<NutritionPage />);
    expect((await screen.findByTestId("stale-weight")).textContent).toContain("20 días");
  });
});

describe("datos que faltan (409 del motor)", () => {
  it("sin equation_sex no hay objetivos de calorías: se explica y se puede elegir", async () => {
    const calls = mockApi(
      base({
        "/api/proxy/coach/targets": { status: 409, body: { code: "profile_incomplete", field: "equation_sex" } },
        "/api/proxy/me/profile": (init) => ({ body: init?.method === "PATCH" ? { ...PROFILE, equation_sex: "female" } : PROFILE }),
      }),
    );
    renderApp(<NutritionPage />);
    const prompt = await screen.findByTestId("equation-sex-prompt");
    expect(prompt.textContent).toContain(CATALOGS.es.nutrition.noSex.title);
    // la pantalla sigue siendo usable: el diario no tiene objetivo, solo kcal
    expect(screen.getByTestId("kcal-today").textContent).toContain("kcal");
    expect(screen.getByTestId("kcal-today").textContent).not.toContain("/");
    fireEvent.click(screen.getByTestId("equation-sex-female"));
    await waitFor(() =>
      expect(calls).toHaveBeenCalledWith("/api/proxy/me/profile", expect.objectContaining({ method: "PATCH", body: JSON.stringify({ equation_sex: "female" }) })),
    );
  });

  it("sin peso lo pide ahí mismo (beta: nada de un peso inventado) y lleva a registrarlo", async () => {
    mockApi(base({ "/api/proxy/coach/targets": { status: 409, body: { code: "profile_incomplete", field: "weight_kg" } } }));
    renderApp(<NutritionPage />);
    const missing = await screen.findByTestId("targets-missing");
    expect(missing.getAttribute("data-field")).toBe("weight_kg");
    expect(missing.querySelector("a")?.getAttribute("href")).toBe("/biometrics/new");
    expect(await within(missing).findByLabelText(CATALOGS.es.weightPrompt.label)).toBeTruthy();
    expect(screen.getByTestId("no-targets-note")).toBeTruthy();
  });

  it("con no_weight_targets no pide el peso aunque falte", async () => {
    mockApi(
      base({
        "/api/proxy/coach/targets": { status: 409, body: { code: "profile_incomplete", field: "weight_kg" } },
        "/api/proxy/coach/safety": { body: { ...SAFETY, flags: { ...SAFETY.flags, no_weight_targets: true } } },
      }),
    );
    renderApp(<NutritionPage />);
    await screen.findByTestId("no-targets-note");
    await waitFor(() => expect(screen.queryByLabelText(CATALOGS.es.weightPrompt.label)).toBeNull());
    expect(screen.queryByTestId("targets-missing")).toBeNull();
  });

  it("sin otro dato del perfil lleva al onboarding", async () => {
    mockApi(base({ "/api/proxy/coach/targets": { status: 409, body: { code: "profile_incomplete", field: "screening.scoff_yes_count" } } }));
    renderApp(<NutritionPage />);
    expect((await screen.findByTestId("targets-missing")).querySelector("a")?.getAttribute("href")).toBe("/onboarding");
  });

  it("un menor de 18 ve el motivo y ningún objetivo ni selector de objetivo", async () => {
    const under18 = {
      code: "under_18", rule_key: "recovery-habits/x", grade: null, params: {},
      text: "menor de 18 años, fuera del alcance del coach", professional: "pediatra", severity: "refer" as const,
    };
    mockApi(
      base({
        "/api/proxy/coach/targets": {
          body: {
            ...TARGETS, blocked: { code: "no_calorie_targets", reason_code: "under_18" }, kcal: null, macros: null,
            equation: null, rules: {}, reasons: [under18], deficit_blocked: true,
          },
        },
        "/api/proxy/coach/safety": { body: { ...SAFETY, refer_gp: true, deferral_line: "DERIVACIÓN" } },
        "/api/proxy/coach/weigh-in": { body: { ...WEIGH_IN, blocked: true } },
      }),
    );
    renderApp(<NutritionPage />);
    expect((await screen.findByTestId("deficit-blocked")).textContent).toContain("menor de 18");
    expect(screen.queryByTestId("goal-perder")).toBeNull();
    expect(screen.queryByTestId("targets-details")).toBeNull();
    expect(screen.getByTestId("weigh-card").textContent).not.toMatch(/kg|Pesaje en/);
  });

  it("un menor de 18 tampoco ve el selector de objetivo en Objetivo y pesaje", async () => {
    mockApi(
      base({
        "/api/proxy/coach/targets": {
          body: { ...TARGETS, blocked: { code: "no_calorie_targets", reason_code: "under_18" }, kcal: null, macros: null, equation: null, rules: {}, reasons: [], deficit_blocked: true },
        },
        "/api/proxy/coach/weigh-in": { body: { ...WEIGH_IN, blocked: true } },
      }),
    );
    renderApp(<WeighInPage />);
    await screen.findByTestId("weigh-blocked");
    await waitFor(() => expect(screen.queryByTestId("goal-perder")).toBeNull());
  });
});

describe("suelo calórico", () => {
  it("se explica con su regla y su chip", async () => {
    const floor = {
      code: "floor_raised", rule_key: "nutrition/low-and-very-low-calorie-diets-need-clinical-supervision", grade: "strong",
      params: { floor_kcal: 1200 }, text: "subido al suelo de 1200 kcal; bajar más exige supervisión clínica",
      professional: null, severity: "limit" as const,
    };
    mockApi(base({ "/api/proxy/coach/targets": { body: { ...TARGETS, kcal: 1200, clamped: true, reasons: [floor, ...TARGETS.reasons] } } }));
    renderApp(<NutritionPage />);
    const limits = await screen.findByTestId("targets-limits");
    const reason = within(limits).getByTestId("safety-reason");
    expect(reason.getAttribute("data-code")).toBe("floor_raised");
    expect(reason.textContent).toContain("1200 kcal");
    expect(within(reason).getByTestId("evidence-chip").getAttribute("data-grade")).toBe("strong");
  });
});

describe("F6: el diario dice de dónde sale cada entrada", () => {
  it("la comida del menú marcada en Hoy suma, lleva su origen y se quita desde Hoy", async () => {
    const d = new Date();
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    localStorage.setItem(`flp_nutri_${iso}`, JSON.stringify([
      { id: `menu-${iso}-breakfast`, meal: "Desayuno", name: "Avena con yogur", grams: null, kcal: 410, p: 18, c: 60, f: 9,
        source: "menu", link: `menu:${iso}:breakfast` },
      { id: "a1", meal: "Desayuno", name: "Plátano", grams: 120, kcal: 107, p: 1, c: 27, f: 0 }, // antigua, sin origen
      { id: "a2", meal: "Desayuno", name: "Pan", grams: 60, kcal: 150, p: 5, c: 28, f: 1, source: "photo" },
    ]));
    mockApi(base());
    renderApp(<NutritionPage />);
    await screen.findByText(/\/ 2600 kcal/);
    expect(screen.getAllByText("667 kcal").length).toBeGreaterThan(0); // el menú suma con lo demás
    fireEvent.click(screen.getByRole("button", { name: /Desayuno/ })); // la fila se abre para ver las entradas
    const sources = screen.getAllByTestId("diary-source");
    expect(sources.map((s) => s.dataset.source)).toEqual(["menu", "manual", "photo"]);
    expect(sources[0].textContent).toContain("Del menú: marcada «Hecha» en Hoy");
    expect(sources[1].textContent).toBe("Apuntado a mano");
    expect(sources[2].textContent).toBe("Foto del plato");
    // La del menú no se borra aquí: lleva a Hoy, donde se desmarca
    expect(screen.getByRole("link", { name: /Avena con yogur: se quita desmarcando la comida en Hoy/ }).getAttribute("href")).toBe("/today");
    expect(screen.queryByRole("button", { name: /Avena con yogur/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Plátano/ })).toBeTruthy();
  });
});
