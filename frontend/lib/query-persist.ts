"use client";

/* Caché de React Query guardada en el móvil (apertura rápida).
 *
 * Al abrir la app, cada pantalla se pinta al momento con los últimos datos que vio este dispositivo
 * y se refresca sola en segundo plano (stale-while-revalidate): no se espera al servidor (Render y
 * Neon dormidos) para enseñar nada.
 *
 * Dónde: IndexedDB (idb-keyval), no localStorage. localStorage tiene ~5 MB por origen y ahí viven
 * las colas `flp_pending_*` de entrenos y user-state: si la caché (menús, historial…) lo llenase,
 * esas escrituras fallarían en silencio y se perderían datos. IndexedDB tiene cuota de sobra y no
 * bloquea el hilo principal al leer.
 *
 * Qué no se guarda: tokens (la sesión va en cookies httpOnly, nunca en React Query), las claves
 * personales del menú con IA (`menu-tokens`), la suscripción push, búsquedas sueltas y las
 * mutaciones (las de la cola sin red siguen en memoria como antes, ver lib/offline.ts).
 *
 * Cuándo se tira: al cerrar sesión, con un 401 (sesión caducada), al iniciar sesión, si cambia el
 * dueño del dispositivo (`flp_owner_uid`), con cada despliegue (id del build) y a los 7 días. */

import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { defaultShouldDehydrateQuery, type Query } from "@tanstack/react-query";
import type { PersistQueryClientOptions } from "@tanstack/react-query-persist-client";
import { createStore, del, get, set, type UseStore } from "idb-keyval";

export const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const PERSIST_KEY = "flp-rq";
const DB_NAME = "flp-cache";
const STORE_NAME = "react-query";
const RESTORE_BUDGET_MS = 1_000;
const OWNER_KEY = "flp_owner_uid"; // lo fija claimDeviceOwner (lib/user-state.ts)

/** Id del build (next.config.ts): cada despliegue empieza con la caché vacía, por si cambió la forma
 * de algún dato (lo restaurado no pasa por los esquemas zod). */
export const BUILD_ID = process.env.FLP_BUILD_ID ?? "dev";

/** Consultas que no se guardan en el móvil (primer elemento de la clave). */
const NO_PERSIST = new Set([
  "menu-tokens", // claves personales para la IA del usuario
  "push", // la suscripción a avisos de este navegador
  "session-check", // aviso puntual al registrar una sesión
  "foods", // búsquedas
  "chain-catalogue", // búsquedas
  "barcode", // escaneos sueltos
]);

export function shouldPersistQuery(query: Query): boolean {
  const head = query.queryKey[0];
  return defaultShouldDehydrateQuery(query) && !(typeof head === "string" && NO_PERSIST.has(head));
}

/** Dueño del dispositivo: la caché de otra cuenta no se restaura nunca. */
export function cacheBuster(): string {
  let owner = "";
  try {
    owner = localStorage.getItem(OWNER_KEY) ?? "";
  } catch { /* sin localStorage */ }
  return `${BUILD_ID}|${owner}`;
}

let store: UseStore | null = null;
let blocked = false;

function idb(): UseStore | null {
  if (typeof indexedDB === "undefined") return null;
  try {
    store ??= createStore(DB_NAME, STORE_NAME);
    return store;
  } catch {
    return null;
  }
}

/** Lo que escribe el persister; con `blocked` (cerrando sesión) no escribe ni lee nada. */
const storage = {
  getItem: async (key: string): Promise<string | null> => {
    const s = idb();
    if (!s || blocked) return null;
    // Con tope: si IndexedDB se cuelga (algún modo privado), se abre sin caché en vez de esperar.
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), RESTORE_BUDGET_MS));
    return Promise.race([get<string>(key, s).then((v) => v ?? null), timeout]);
  },
  setItem: async (key: string, value: string): Promise<void> => {
    const s = idb();
    if (!s || blocked) return;
    await set(key, value, s);
  },
  removeItem: async (key: string): Promise<void> => {
    const s = idb();
    if (s) await del(key, s);
  },
};

export function persistOptions(): Omit<PersistQueryClientOptions, "queryClient"> {
  return {
    persister: createAsyncStoragePersister({
      storage: typeof window === "undefined" ? undefined : storage,
      key: PERSIST_KEY,
      throttleTime: 1_000,
    }),
    maxAge: CACHE_MAX_AGE_MS,
    buster: cacheBuster(),
    dehydrateOptions: {
      shouldDehydrateQuery: shouldPersistQuery,
      // Las mutaciones en pausa llevan funciones (mutationFn, meta.offlineField) que no se pueden
      // guardar: siguen en memoria como antes.
      shouldDehydrateMutation: () => false,
    },
  };
}

/** Borra la caché guardada y deja de escribirla hasta la próxima carga de página (logout, 401,
 * login). Nunca rechaza y no tarda más de `budgetMs`: salir de la cuenta no espera a IndexedDB. */
export async function clearPersistedCache(budgetMs = 1_500): Promise<void> {
  blocked = true;
  const s = idb();
  if (!s) return;
  await Promise.race([
    del(PERSIST_KEY, s).catch(() => {}),
    new Promise<void>((resolve) => setTimeout(resolve, budgetMs)),
  ]);
}

/** ¿Se está saliendo de la cuenta (tras `clearPersistedCache`)? Entonces no se pide nada nuevo. */
export function isLeavingSession(): boolean {
  return blocked;
}

/** Solo para tests. */
export function resetPersistBlock(): void {
  blocked = false;
}
