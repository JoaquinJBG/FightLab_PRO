"use client";

// Qué toca hoy en el gimnasio, con UNA sola regla para Hoy, el hub de Entreno y Gimnasio.
//
// Había dos fuentes que no se hablaban: Hoy y el hub leían el plan de la semana activo
// (`/coach/today`, el `WeeklyPlan` del servidor) y Gimnasio leía «Tu semana» (`gym_week`, un
// enfoque por día que el atleta elige a mano en Gimnasio). Sin plan generado, Hoy decía «Sin plan»
// mientras Gimnasio ofrecía «Empezar entreno · Full body». Ahora: si hay plan activo, manda el plan
// (y «Tu semana» no se usa); si no, cuenta lo que pone «Tu semana» para hoy.

import { useUserState } from "./user-state";
import { DAYS, type Day } from "./plan";
import type { TodayState } from "./today";

export const GYM_WEEK_KEY = "gym_week";
export const REST_FOCUS = "Descanso";
export const CARDIO_FOCUS = "Cardio";
export const DEFAULT_GYM_WEEK: readonly string[] = Object.freeze(Array(7).fill(REST_FOCUS));

/** «Tu semana» bien formada (7 enfoques, lunes primero) o la semana de descanso. */
export function normalizeGymWeek(value: unknown): string[] {
  return Array.isArray(value) && value.length === 7 && value.every((v) => typeof v === "string")
    ? (value as string[])
    : [...DEFAULT_GYM_WEEK];
}

/** «Tu semana» de Gimnasio, sincronizada con la cuenta. */
export function useGymWeek() {
  const { value, setValue, hydrated } = useUserState<string[]>(GYM_WEEK_KEY, [...DEFAULT_GYM_WEEK]);
  return { week: normalizeGymWeek(value), setWeek: setValue, hydrated };
}

/** Día de la semana local (lunes primero), para cuando el servidor aún no ha dicho cuál es. */
export function localWeekday(now = new Date()): Day {
  return DAYS[(now.getDay() + 6) % 7];
}

export type TodayGym =
  /** El plan activo pone una sesión de gimnasio hoy. */
  | { source: "plan"; session: string; exercises: string[] }
  /** Sin plan activo, «Tu semana» pone un enfoque hoy (también puede ser «Cardio»). */
  | { source: "week"; focus: string }
  | null;

/**
 * Lo que toca hoy en el gimnasio. `plan` es el de `/coach/today` (`undefined` si aún no se sabe o
 * no respondió: entonces se usa «Tu semana», como hacía Gimnasio). Con plan activo, manda el plan
 * aunque hoy no ponga gimnasio.
 */
export function todayGym(plan: TodayState["plan"] | undefined, week: readonly string[], weekday: Day): TodayGym {
  if (plan) {
    const e = plan.entries.find((x) => x.kind === "gym" && x.session);
    return e ? { source: "plan", session: e.session!, exercises: e.exercises ?? [] } : null;
  }
  const focus = week[DAYS.indexOf(weekday)];
  return focus && focus !== REST_FOCUS ? { source: "week", focus } : null;
}

/** Adónde lleva «Empezar» para lo de hoy. */
export function gymStartHref(g: TodayGym): string {
  if (g?.source === "plan") return `/training/gym/session?plan=${encodeURIComponent(g.session)}`;
  if (g?.source === "week" && g.focus !== CARDIO_FOCUS) return `/training/gym/session?focus=${encodeURIComponent(g.focus)}`;
  return "/training/gym/session";
}
