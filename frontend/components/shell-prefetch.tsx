"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useIsFetching, useIsRestoring, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  biometricsQuery,
  profileQuery,
  safetyQuery,
  screeningQuery,
  targetsQuery,
  trendQuery,
  weighInQuery,
  zonesQuery,
} from "@/lib/hooks";
import { todayQuery } from "@/lib/today";
import { isLeavingSession } from "@/lib/query-persist";

type AnyQuery = Parameters<QueryClient["prefetchQuery"]>[0];

/** Lo que piden las pestañas principales (Hoy, Entreno, Nutrición, Progreso, Coach). */
const TAB_QUERIES = [todayQuery, profileQuery, screeningQuery, safetyQuery, weighInQuery, targetsQuery, biometricsQuery, trendQuery, zonesQuery] as AnyQuery[];

/** Lo que pinta cada portada. Sin caché, el gate del perfil no deja montar la pantalla hasta que
 * llega el perfil, y la pantalla no pedía sus datos hasta entonces: dos idas y vueltas seguidas.
 * Se piden a la vez que el perfil. */
const ROUTE_QUERIES: Record<string, AnyQuery[]> = {
  "/today": [todayQuery],
  "/training": [todayQuery],
  "/dashboard": [biometricsQuery, trendQuery, weighInQuery, zonesQuery],
  "/nutrition": [targetsQuery, safetyQuery, weighInQuery],
  "/coach": [biometricsQuery, safetyQuery, weighInQuery],
} as Record<string, AnyQuery[]>;

/** Pide en segundo plano lo que no esté fresco: lo que ya está fresco no se vuelve a pedir, y lo
 * que acaba de fallar tampoco (sus reintentos son cosa de su pantalla y del gate del perfil). */
export function prefetchQueries(qc: QueryClient, queries: AnyQuery[]): Promise<void[]> {
  const pending = queries.filter((q) => qc.getQueryState(q.queryKey)?.status !== "error");
  return Promise.all(pending.map((q) => qc.prefetchQuery(q)));
}

export function prefetchTabs(qc: QueryClient): Promise<void[]> {
  return prefetchQueries(qc, TAB_QUERIES);
}

/** Al abrir la app: los datos de la portada abierta, en paralelo con el perfil. Después, cuando
 * la pantalla ya tiene lo suyo (nada pidiéndose), los de las demás pestañas: al cambiar de pestaña
 * ya están (y quedan guardados en el móvil para la próxima apertura). Sin red, React Query las deja
 * en pausa. Una vez por carga de la app. */
export function ShellPrefetch() {
  const qc = useQueryClient();
  const pathname = usePathname();
  const restoring = useIsRestoring();
  const fetching = useIsFetching();
  const first = useRef(false);
  const done = useRef(false);

  useEffect(() => {
    if (first.current || restoring || isLeavingSession()) return;
    first.current = true;
    const route = ROUTE_QUERIES[pathname ?? ""];
    if (route) void prefetchQueries(qc, route);
  }, [qc, restoring, pathname]);

  useEffect(() => {
    if (done.current || restoring || fetching > 0) return;
    // Un respiro para que la pantalla abierta lance sus peticiones primero.
    const timer = setTimeout(() => {
      if (done.current || isLeavingSession()) return;
      done.current = true;
      void prefetchTabs(qc);
    }, 300);
    return () => clearTimeout(timer);
  }, [qc, restoring, fetching]);

  return null;
}
