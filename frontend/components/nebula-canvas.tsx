"use client";

import { useEffect, useRef } from "react";

/**
 * Nebulosa fluida en WebGL (estilo Google Stitch): ruido fractal con
 * deformación de dominio (domain warping) que fluye continuamente, mapeado a
 * una paleta azul → violeta → magenta (oscuro) o cobalto → coral en acuarela
 * sobre niebla (claro), y concentrado en los laterales.
 * Render a baja resolución (la nebulosa es difusa) para ir ligero en móvil.
 * Si WebGL no está disponible, no pinta nada y queda el fallback CSS de detrás.
 *
 * En GPU de móvil (Mali, prueba en un Honor) se veía a bloques y con cortes horizontales:
 * - el ruido usaba `fract(sin(x) * 43758)` con coordenadas que crecían sin fin con el tiempo, y el
 *   `sin` de números grandes en esas GPU pierde la precisión: bloques. Ahora el hash no usa `sin`,
 *   la rejilla del ruido se repite cada WRAP celdas (las coordenadas no pasan de ahí) y el tiempo
 *   va y vuelve suave dentro de un margen corto (`flowTime`): nada crece aunque la app siga abierta;
 * - se pedía `highp` sin mirar si la GPU lo tiene: ahora se pregunta (getShaderPrecisionFormat) y,
 *   sin él, se usa `mediump` con una rejilla más corta;
 * - cada cambio de alto de la ventana (la barra de Chrome que sube y baja mientras carga una
 *   página) reasignaba el lienzo y lo dejaba en negro hasta el siguiente fotograma: ahora solo se
 *   reasigna si cambia el ancho o el alto cambia mucho, y se pinta en el acto;
 * - un poco de tramado quita las bandas de 8 bits en los degradados oscuros.
 */

/** Fragment shader con la precisión que tenga la GPU. Con `mediump` la rejilla del ruido se
    repite antes (16 celdas) para que las coordenadas sigan siendo pequeñas. */
export function fragmentSource(highp: boolean): string {
  return `
precision ${highp ? "highp" : "mediump"} float;
#define WRAP ${highp ? "64.0" : "16.0"}
uniform vec2 uRes;
uniform float uTime;
uniform float uLight;   // 0 = oscuro, 1 = claro

// Hash sin seno (Dave Hoskins): estable en GPU de móvil
float hash(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
// Ruido de valor periódico: la rejilla se repite cada WRAP celdas
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 i0 = mod(i, WRAP), i1 = mod(i + 1.0, WRAP);
  float a = hash(i0), b = hash(vec2(i1.x, i0.y));
  float c = hash(vec2(i0.x, i1.y)), d = hash(i1);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  p = mod(p, WRAP);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    // El ruido se repite cada WRAP: llevar p a [0, WRAP) no cambia nada y lo mantiene pequeño
    p = mod(p * 2.03, WRAP);
    a *= 0.5;
  }
  return v;
}

void main(){
  vec2 uv = gl_FragCoord.xy / uRes.xy;
  vec2 p = uv;
  p.x *= uRes.x / uRes.y;          // corrige aspecto
  float t = uTime * 0.06;

  // Domain warping para un flujo orgánico
  vec2 q = vec2(fbm(p * 1.6 + vec2(0.0, t)), fbm(p * 1.6 + vec2(5.2, 1.3) + vec2(t, 0.0)));
  vec2 r = vec2(fbm(p * 1.6 + 3.0 * q + vec2(1.7, 9.2) + t * 0.7),
                fbm(p * 1.6 + 3.0 * q + vec2(8.3, 2.8) - t * 0.6));
  float f = fbm(p * 1.6 + 3.2 * r);
  f = clamp(f * 1.25, 0.0, 1.0);

  // Intensidad: concentrar en los laterales y suavizar arriba/abajo
  float sides = pow(abs(uv.x - 0.5) * 2.0 + 1e-4, 1.35);
  float vert  = smoothstep(0.05, 0.5, uv.y) * (1.0 - smoothstep(0.6, 1.05, uv.y));
  float intensity = pow(f + 1e-4, 1.6) * (0.35 + 0.95 * sides) * (0.55 + 0.55 * vert);

  vec3 outc;
  if (uLight < 0.5) {
    // Oscuro: azul -> violeta -> magenta sumado (screen) sobre negro azulado
    vec3 blue   = vec3(0.16, 0.40, 1.00);
    vec3 violet = vec3(0.52, 0.26, 1.00);
    vec3 magenta= vec3(0.78, 0.28, 1.00);
    vec3 col = mix(blue, violet, smoothstep(0.30, 0.65, f));
    col = mix(col, magenta, smoothstep(0.62, 0.92, f));
    vec3 base = vec3(0.010, 0.013, 0.026);
    outc = base + col * intensity * 0.95;
  } else {
    // Claro: cobalto -> pizarra -> coral, mezclado como acuarela sobre la niebla
    vec3 cobalt = vec3(0.165, 0.447, 0.639);  // #2A72A3
    vec3 slate  = vec3(0.451, 0.541, 0.604);  // #738A9A
    vec3 coral  = vec3(0.976, 0.447, 0.475);  // #F97279
    vec3 col = mix(cobalt, slate, smoothstep(0.30, 0.60, f));
    col = mix(col, coral, smoothstep(0.55, 0.90, f));
    vec3 fog = vec3(0.906, 0.933, 0.949);     // #E7EEF2
    outc = mix(fog, col, clamp(intensity * 0.55, 0.0, 0.6));
  }

  // Tramado de ±0,5/255 contra las bandas de 8 bits
  outc += (hash(mod(gl_FragCoord.xy, 256.0)) - 0.5) / 255.0;
  gl_FragColor = vec4(outc, 1.0);
}
`;
}

/** Medio periodo del vaivén del tiempo (s). */
export const FLOW_PERIOD_S = 240;

/**
 * Tiempo del flujo, acotado: va y vuelve suave (coseno) entre 0 y 2·FLOW_PERIOD_S/π en vez de
 * crecer sin fin. A media vuelta avanza 1 unidad/s, como antes; a la velocidad del shader (0,06)
 * el giro de sentido no se nota.
 */
export function flowTime(seconds: number): number {
  const amp = FLOW_PERIOD_S / Math.PI;
  return amp * (1 - Math.cos((Math.PI * seconds) / FLOW_PERIOD_S));
}

/** Escala del lienzo frente a los px CSS: la nebulosa es difusa y el navegador la suaviza al
    estirarla. Algo más que antes (0,6) en pantallas densas, sin pasar de 0,85 (rendimiento). */
export function renderScale(dpr: number): number {
  return Math.min(0.85, Math.max(0.6, dpr * 0.3));
}

/** ¿Hay que reasignar el lienzo? Solo si cambia el ancho o el alto cambia más de un 15 %: la barra
    de direcciones de Chrome que sube y baja solo estira un poco lo que ya hay. */
export function needsResize(cur: { w: number; h: number }, next: { w: number; h: number }): boolean {
  if (cur.w !== next.w) return true;
  return Math.abs(next.h - cur.h) > cur.h * 0.15;
}

const VERT = `
attribute vec2 p;
void main(){ gl_Position = vec4(p, 0.0, 1.0); }
`;

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

export type NebulaTheme = "dark" | "light";

/** Tema de la página: hoy solo `data-theme="light"` en <html> enciende el claro
    (la fase 5 sumará prefers-color-scheme). */
function pageTheme(): NebulaTheme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

/**
 * `theme` fija la paleta; sin él, sigue a `data-theme` de <html> y cambia en
 * caliente si el atributo cambia.
 */
export function NebulaCanvas({ theme }: { theme?: NebulaTheme } = {}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", {
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
    });
    if (!gl) return;

    // highp solo si la GPU lo tiene en el fragment shader (si no, ni compilaría)
    const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, fragmentSource(!!hp && hp.precision > 0));
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, "uRes");
    const uTime = gl.getUniformLocation(prog, "uTime");
    const uLight = gl.getUniformLocation(prog, "uLight");
    let light = (theme ?? pageTheme()) === "light";

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let start = 0;
    let last = 0;
    // Con movimiento reducido, un fotograma quieto (el mismo de siempre)
    let elapsed = reduce ? 12 : 0;
    const draw = () => {
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, reduce ? elapsed : flowTime(elapsed));
      gl.uniform1f(uLight, light ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    // A ~30 fps: es un fondo que se mueve despacio y así la GPU del móvil va desahogada
    const FRAME_MS = 1000 / 30;
    const render = (ts: number) => {
      if (!reduce) {
        if (!start) start = ts;
        if (last && ts - last < FRAME_MS - 2) {
          raf = requestAnimationFrame(render);
          return;
        }
        last = ts;
        elapsed = (ts - start) / 1000;
      }
      draw();
      if (!reduce) raf = requestAnimationFrame(render);
    };

    // Render a baja resolución (nebulosa difusa => barato); el navegador la suaviza al estirarla
    const resize = (force = false) => {
      const scale = renderScale(window.devicePixelRatio || 1);
      const next = {
        w: Math.max(1, Math.floor(window.innerWidth * scale)),
        h: Math.max(1, Math.floor(window.innerHeight * scale)),
      };
      if (!force && !needsResize({ w: canvas.width, h: canvas.height }, next)) return;
      canvas.width = next.w;
      canvas.height = next.h;
      gl.viewport(0, 0, next.w, next.h);
      draw(); // reasignar el lienzo lo borra: se pinta ya, sin esperar al siguiente fotograma
    };
    resize(true);
    const onResize = () => resize();
    window.addEventListener("resize", onResize);

    raf = requestAnimationFrame(render);

    // Sin tema fijo, sigue a <html data-theme>. Con movimiento reducido no hay
    // bucle: se repinta un fotograma quieto al cambiar.
    const observer = theme
      ? null
      : new MutationObserver(() => {
          const next = pageTheme() === "light";
          if (next === light) return;
          light = next;
          if (reduce) raf = requestAnimationFrame(render);
        });
    observer?.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
      window.removeEventListener("resize", onResize);
      const ext = gl.getExtension("WEBGL_lose_context");
      ext?.loseContext();
    };
  }, [theme]);

  return <canvas ref={ref} className="neb-canvas" aria-hidden="true" />;
}
