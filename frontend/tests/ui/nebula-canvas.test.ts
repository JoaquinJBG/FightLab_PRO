import { describe, expect, it } from "vitest";
import { FLOW_PERIOD_S, flowTime, fragmentSource, needsResize, renderScale } from "@/components/nebula-canvas";

// La nebulosa se veía a bloques y con cortes en un móvil con GPU Mali (docs: nebula-canvas.tsx)
describe("nebulosa de fondo", () => {
  it("pide highp solo si la GPU lo tiene; con mediump, rejilla corta", () => {
    expect(fragmentSource(true)).toMatch(/precision highp float;\s+#define WRAP 64\.0/);
    expect(fragmentSource(false)).toMatch(/precision mediump float;\s+#define WRAP 16\.0/);
  });

  it("el ruido no usa sin() (pierde precisión con números grandes en GPU de móvil)", () => {
    expect(fragmentSource(true)).not.toMatch(/\bsin\(/);
    // y mantiene el tema claro
    expect(fragmentSource(true)).toContain("uLight < 0.5");
  });

  it("el tiempo del flujo está acotado y empieza en 0", () => {
    expect(flowTime(0)).toBe(0);
    const max = (2 * FLOW_PERIOD_S) / Math.PI;
    for (const s of [1, 60, FLOW_PERIOD_S, 3_600, 86_400 * 7]) {
      expect(flowTime(s)).toBeGreaterThanOrEqual(0);
      expect(flowTime(s)).toBeLessThanOrEqual(max + 1e-9);
    }
    // Al principio avanza como antes (~1 unidad por segundo a media vuelta)
    expect(flowTime(FLOW_PERIOD_S / 2 + 0.5) - flowTime(FLOW_PERIOD_S / 2 - 0.5)).toBeCloseTo(1, 2);
  });

  it("resolución moderada según la densidad de la pantalla", () => {
    expect(renderScale(1)).toBe(0.6);
    expect(renderScale(2.625)).toBeCloseTo(0.7875);
    expect(renderScale(4)).toBe(0.85);
  });

  it("la barra de Chrome que sube y baja no reasigna el lienzo; girar el móvil sí", () => {
    expect(needsResize({ w: 300, h: 600 }, { w: 300, h: 640 })).toBe(false);
    expect(needsResize({ w: 300, h: 600 }, { w: 300, h: 400 })).toBe(true);
    expect(needsResize({ w: 300, h: 600 }, { w: 600, h: 300 })).toBe(true);
  });
});
