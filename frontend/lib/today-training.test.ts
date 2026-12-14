import { describe, expect, it } from "vitest";
import { DEFAULT_GYM_WEEK, gymStartHref, localWeekday, normalizeGymWeek, todayGym } from "./today-training";

const WEEK = ["Full body", "Descanso", "Pierna", "Descanso", "Cardio", "Descanso", "Descanso"];
const plan = (entries: unknown[]) => ({ id: 1, week_start: "2026-12-14", type: "gym" as const, entries: entries as never[] });

describe("qué toca hoy en el gimnasio (una sola regla para Hoy, Entreno y Gimnasio)", () => {
  it("con plan activo manda el plan, aunque «Tu semana» diga otra cosa", () => {
    const g = todayGym(plan([{ kind: "gym", session: "B", exercises: ["Sentadilla"] }]), WEEK, "mon");
    expect(g).toEqual({ source: "plan", session: "B", exercises: ["Sentadilla"] });
    expect(gymStartHref(g)).toBe("/training/gym/session?plan=B");
  });

  it("con plan activo y hoy sin gimnasio: nada, no se cuela «Tu semana»", () => {
    expect(todayGym(plan([{ kind: "cardio", minutes: 30 }]), WEEK, "mon")).toBeNull();
    expect(todayGym(plan([]), WEEK, "mon")).toBeNull();
  });

  it("sin plan (null) o sin respuesta (undefined): lo que pone «Tu semana» hoy", () => {
    expect(todayGym(null, WEEK, "mon")).toEqual({ source: "week", focus: "Full body" });
    expect(todayGym(undefined, WEEK, "wed")).toEqual({ source: "week", focus: "Pierna" });
    expect(gymStartHref({ source: "week", focus: "Full body" })).toBe("/training/gym/session?focus=Full%20body");
  });

  it("descanso en «Tu semana»: nada; Cardio no abre una sesión de gimnasio con foco", () => {
    expect(todayGym(null, WEEK, "tue")).toBeNull();
    expect(todayGym(null, DEFAULT_GYM_WEEK, "mon")).toBeNull();
    expect(gymStartHref({ source: "week", focus: "Cardio" })).toBe("/training/gym/session");
    expect(gymStartHref(null)).toBe("/training/gym/session");
  });

  it("«Tu semana» mal guardada (formato viejo) cuenta como semana de descanso", () => {
    expect(normalizeGymWeek({ days: [1, 3, 5] })).toEqual([...DEFAULT_GYM_WEEK]);
    expect(normalizeGymWeek(["Full body"])).toEqual([...DEFAULT_GYM_WEEK]);
    expect(normalizeGymWeek(WEEK)).toBe(WEEK);
  });

  it("el día local empieza en lunes", () => {
    expect(localWeekday(new Date(2026, 11, 14))).toBe("mon"); // lunes 14 de diciembre de 2026
    expect(localWeekday(new Date(2026, 11, 20))).toBe("sun");
  });
});
