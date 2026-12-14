import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderEn, expectClean } from "./i18nB-helpers";
import GymPage from "@/app/(shell)/training/gym/page";

// Gimnasio usa la misma regla que Hoy y el hub para «lo de hoy» (lib/today-training): con plan
// activo manda el plan; sin él, «Tu semana». Antes Gimnasio solo miraba «Tu semana» y Hoy/Entreno
// solo el plan, y decían cosas distintas el mismo día.
const today = vi.hoisted(() => ({ value: { data: undefined } as { data: unknown } }));
vi.mock("@/lib/today", async (orig) => ({ ...(await orig<typeof import("@/lib/today")>()), useToday: () => today.value }));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => null }), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/activities", () => ({
  fetchServerMetrics: vi.fn(async () => null), rejectedActivities: () => [], dismissRejected: vi.fn(),
  fetchServerActivities: vi.fn(async () => null), pendingQueueItems: () => [], mergeByClientId: (...xs: unknown[][]) => xs.flat(),
}));

const WEEK = ["Full body", "Descanso", "Descanso", "Descanso", "Descanso", "Descanso", "Descanso"];

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("flp_gym_week", JSON.stringify(WEEK));
});

describe("Gimnasio: lo de hoy (en)", () => {
  it("con plan activo: Empezar abre la sesión del plan y «Tu semana» remite a Mi semana", async () => {
    today.value = {
      data: { weekday: "mon", plan: { id: 1, week_start: "2026-12-14", type: "gym", entries: [{ kind: "gym", session: "A", exercises: [] }] } },
    };
    const { container } = renderEn(<GymPage />);
    const start = await screen.findByRole("link", { name: "▶ Start workout · session A" });
    expect(start.getAttribute("href")).toBe("/training/gym/session?plan=A");
    expect(screen.getByTestId("gym-week-from-plan").querySelector('a[href="/training/plan"]')).toBeTruthy();
    expect(container.querySelector("select")).toBeNull();
    expectClean(container);
  });

  it("sin plan: «Tu semana» manda, como en Hoy y el hub", async () => {
    today.value = { data: { weekday: "mon", plan: null } };
    const { container } = renderEn(<GymPage />);
    const start = await screen.findByRole("link", { name: "▶ Start workout · Full body" });
    expect(start.getAttribute("href")).toBe("/training/gym/session?focus=Full%20body");
    expect(screen.getByText("Your week")).toBeTruthy();
    expect(container.querySelectorAll("select").length).toBe(7);
    expectClean(container);
  });
});
