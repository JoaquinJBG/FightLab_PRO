"use client";

import { MutationCache, QueryCache, QueryClient, onlineManager } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { useState } from "react";
import { handleQueryError } from "./hooks";
import { watchOfflineQueue } from "./offline";
import { CACHE_MAX_AGE_MS, persistOptions } from "./query-persist";

/** Status HTTP de un error de consulta, si lo lleva (`ApiError.status`, `TodayError.status`…, o un
 * `Error("503")` de los hooks más antiguos). */
function statusOf(err: unknown): number | null {
  if (!(err instanceof Error)) return null;
  const s = (err as { status?: unknown }).status;
  if (typeof s === "number") return s;
  return /^\d{3}$/.test(err.message) ? Number(err.message) : null;
}

/** Reintento de una consulta: solo lo pasajero (sin red o servidor despertando: 5xx), dos veces.
 * Un 4xx, un 409 del motor o un dato mal formado no se arreglan reintentando. */
export function retryQuery(failureCount: number, err: unknown): boolean {
  if (failureCount >= 2) return false;
  if (err instanceof TypeError) return true; // fetch sin red / conexión cortada
  const status = statusOf(err);
  return status !== null && status >= 500;
}

export function makeQueryClient(): QueryClient {
  const onError = (err: unknown) => handleQueryError(qc, err);
  const qc: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        retry: retryQuery,
        retryDelay: (n) => 1_000 * 2 ** n, // 1 s, 2 s
        staleTime: 30_000,
        // Lo guardado en el móvil (lib/query-persist.ts) dura 7 días: lo que no se usa no se
        // descarta de memoria antes, o se perdería en la siguiente escritura.
        gcTime: CACHE_MAX_AGE_MS,
      },
    },
  });
  // Sin red, dos cambios del mismo campo no se quedan los dos en cola: gana el último (F5).
  watchOfflineQueue(qc.getMutationCache());
  return qc;
}

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => {
    const qc = makeQueryClient();
    // React Query empieza creyendo que hay red; si la app se abre ya sin ella (desde la caché del
    // service worker), que lo sepa desde el principio y deje los cambios en cola.
    if (typeof window !== "undefined" && navigator.onLine === false) onlineManager.setOnline(false);
    return qc;
  });
  // Se pinta al momento con los datos guardados en el móvil y se refresca en segundo plano.
  const [options] = useState(persistOptions);
  return (
    <PersistQueryClientProvider
      client={client}
      persistOptions={options}
      // Lo restaurado se enseña pero siempre se vuelve a pedir al montar: la copia guardada puede
      // ser de antes del último cambio (se escribe como mucho una vez por segundo y una recarga
      // corta la última escritura) aunque tenga menos de 30 s.
      onSuccess={() => void client.invalidateQueries({ refetchType: "none" })}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
