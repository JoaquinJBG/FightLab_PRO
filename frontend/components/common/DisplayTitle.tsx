import type { ReactNode } from "react";

const NBSP = " ";
// Siglas: dos o más mayúsculas seguidas que no van pegadas a otras letras (IA, AI, MMA, RPE)
const ACRONYM = /(?<!\p{L})(\p{Lu}{2,})(?!\p{L})/u;

/**
 * Texto para un titular `.t-display`, que va todo en minúsculas (firma de la marca):
 * - las siglas se quedan en mayúsculas («menú con tu IA», no «menú con tu ia»);
 * - las dos últimas palabras van unidas con un espacio duro, para que en un móvil estrecho la
 *   última no se quede sola en otra línea.
 */
export function displayTitle(text: string): ReactNode {
  const words = text.trim().split(/\s+/);
  const glued = words.length >= 3 ? [...words.slice(0, -2), words.slice(-2).join(NBSP)].join(" ") : words.join(" ");
  const parts = glued.split(ACRONYM);
  if (parts.length === 1) return glued;
  // `split` con un grupo deja las siglas en las posiciones impares
  return parts.map((p, i) => (i % 2 === 1 ? <span key={i} className="normal-case">{p}</span> : p));
}
