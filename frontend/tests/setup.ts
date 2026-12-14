import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";
import { MENU_CACHE_KEY } from "@/lib/menu";

afterEach(cleanup);
// La copia del último menú (lib/menu) no pasa de una prueba a otra: cada una monta su menú.
afterEach(() => {
  try {
    localStorage.removeItem(MENU_CACHE_KEY);
  } catch { /* entorno sin localStorage */ }
});
