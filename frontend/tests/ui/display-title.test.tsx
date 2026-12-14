import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { displayTitle } from "@/components/common/DisplayTitle";

describe("titular en minúsculas (.t-display)", () => {
  it("«IA» se queda en mayúsculas y no se queda sola en otra línea", () => {
    const { container } = render(<h1 className="t-display">{displayTitle("Menú con tu IA")}</h1>);
    expect(container.textContent).toBe("Menú con tu IA");
    const span = container.querySelector("span.normal-case");
    expect(span?.textContent).toBe("IA");
  });

  it("sin siglas: el mismo texto, con las dos últimas palabras unidas", () => {
    expect(displayTitle("Coach")).toBe("Coach");
    expect(displayTitle("Menu with your AI")).not.toBe("Menu with your AI");
    const { container } = render(<h1>{displayTitle("Mis rutinas de hoy")}</h1>);
    expect(container.textContent).toBe("Mis rutinas de hoy");
    expect(container.querySelector("span")).toBeNull();
  });
});
