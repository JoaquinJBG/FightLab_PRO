import { describe, expect, test } from "vitest";
import { gateView } from "@/components/onboarding-gate";

const base = { isLoading: false, isError: false, incomplete: false, slow: false, retrying: false };
const dashboard = { ...base, pathname: "/dashboard" };

describe("gateView", () => {
  test("no bloquea /training/* mientras carga, tarda o falla el perfil", () => {
    for (const pathname of ["/training/gym/session", "/training/tools", "/training"]) {
      expect(gateView({ ...base, pathname, isLoading: true })).toBe("children");
      expect(gateView({ ...base, pathname, isLoading: true, slow: true })).toBe("children");
      expect(gateView({ ...base, pathname, isError: true })).toBe("children");
    }
  });

  test("fuera de /training: esqueleto al cargar, «despertando» si tarda, error si falla sin margen", () => {
    expect(gateView({ ...dashboard, isLoading: true })).toBe("skeleton");
    expect(gateView({ ...dashboard, isLoading: true, slow: true })).toBe("waking");
    expect(gateView({ ...dashboard, isError: true })).toBe("error");
    expect(gateView({ ...dashboard, isError: true, retrying: true })).toBe("waking");
    expect(gateView(dashboard)).toBe("children");
  });

  test("perfil incompleto fuera de /training: no pinta el shell mientras redirige", () => {
    expect(gateView({ ...dashboard, incomplete: true })).toBe("skeleton");
  });

  test("/trainingfoo no cuenta como /training", () => {
    expect(gateView({ ...base, pathname: "/trainingfoo", isLoading: true })).toBe("skeleton");
  });

  test("apertura rápida: con perfil y cribado guardados no espera ni enseña «Despertando…» aunque el refresco tarde o falle", () => {
    const cached = { ...dashboard, cached: true };
    expect(gateView({ ...cached, isLoading: true, slow: true })).toBe("children");
    expect(gateView({ ...cached, isError: true })).toBe("children");
    expect(gateView({ ...cached, isError: true, retrying: true })).toBe("children");
    expect(gateView({ ...cached, incomplete: true })).toBe("skeleton"); // el onboarding manda igual
  });

  test("mientras se lee la caché del móvil (unos ms): esqueleto, también en /training", () => {
    expect(gateView({ ...dashboard, restoring: true })).toBe("skeleton");
    expect(gateView({ ...base, pathname: "/training/gym/session", restoring: true })).toBe("skeleton");
  });
});
