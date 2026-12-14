import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { persistQueryClientRestore, persistQueryClientSave } from "@tanstack/react-query-persist-client";
import { createStore, get, set } from "idb-keyval";

// Apertura rápida: la caché de React Query se guarda en el móvil (IndexedDB) y se restaura al abrir.
// Al salir de la cuenta (logout o 401) se tira, y la de otra cuenta nunca se restaura.

vi.mock("@/lib/activities", () => ({
  cachedActivityUid: vi.fn(() => "1"),
  resetActivityUid: vi.fn(),
  flushActivities: vi.fn(async () => true),
}));
vi.mock("@/lib/user-state", () => ({ flushUserState: vi.fn(async () => {}), resetUserStateQueue: vi.fn() }));
vi.mock("@/lib/push", () => ({ disablePush: vi.fn(async () => {}) }));

import { PERSIST_KEY, persistOptions, resetPersistBlock, shouldPersistQuery } from "@/lib/query-persist";
import { finishLogout, handleSessionExpired, performLogout, resetSessionExpiredGuard } from "@/lib/hooks";
import { QueryProvider, retryQuery } from "@/lib/query-provider";
import { createElement } from "react";
import { render, screen } from "@testing-library/react";
import { useQuery } from "@tanstack/react-query";

const idb = createStore("flp-cache", "react-query");
const stored = () => get<string>(PERSIST_KEY, idb);

function clientWith(data: Record<string, unknown>) {
  const qc = new QueryClient();
  for (const [k, v] of Object.entries(data)) qc.setQueryData([k], v);
  return qc;
}

async function save(qc: QueryClient) {
  await persistQueryClientSave({ queryClient: qc, ...persistOptions() });
  await vi.waitFor(async () => expect(await stored()).toBeTruthy());
}

async function restore(): Promise<QueryClient> {
  const qc = new QueryClient();
  await persistQueryClientRestore({ queryClient: qc, ...persistOptions() });
  return qc;
}

beforeEach(async () => {
  localStorage.clear();
  localStorage.setItem("flp_owner_uid", "1");
  resetPersistBlock();
  resetSessionExpiredGuard();
  await set(PERSIST_KEY, "", idb);
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("caché de datos guardada en el móvil", () => {
  it("se guarda y, al abrir otra vez, se restaura sin pedir nada", async () => {
    await save(clientWith({ today: { day: "2026-12-14" }, profile: { goal: "maintenance" } }));
    const qc = await restore();
    expect(qc.getQueryData(["today"])).toEqual({ day: "2026-12-14" });
    expect(qc.getQueryData(["profile"])).toEqual({ goal: "maintenance" });
  });

  it("no guarda las claves de la IA del menú, la suscripción push ni las consultas que fallaron", async () => {
    const qc = clientWith({ today: { ok: 1 }, "menu-tokens": { tokens: ["secreto"] }, push: { endpoint: "x" } });
    await save(qc);
    const raw = (await stored())!;
    expect(raw).toContain("today");
    expect(raw).not.toContain("secreto");
    expect(raw).not.toContain("menu-tokens");
    expect(raw).not.toContain("\"push\"");
    const failed = qc.getQueryCache().build(qc, { queryKey: ["safety"] as readonly unknown[] });
    expect(shouldPersistQuery(failed)).toBe(false); // sin datos (pendiente o error)
  });

  it("la caché de otra cuenta no se restaura nunca (y se borra)", async () => {
    await save(clientWith({ profile: { goal: "de la cuenta 1" } }));
    localStorage.setItem("flp_owner_uid", "2"); // otra cuenta ha reclamado el móvil al entrar
    const qc = await restore();
    expect(qc.getQueryData(["profile"])).toBeUndefined();
    expect(await stored()).toBeUndefined();
  });

  it("cerrar sesión la borra y no vuelve a escribirse mientras se sale", async () => {
    await save(clientWith({ profile: { goal: "x" } }));
    await performLogout(10);
    expect(await stored()).toBeUndefined();
    // Lo que se pinte mientras se navega a /login no vuelve a quedar guardado
    await persistQueryClientSave({ queryClient: clientWith({ profile: { goal: "y" } }), ...persistOptions() });
    await new Promise((r) => setTimeout(r, 50));
    expect(await stored()).toBeUndefined();
    finishLogout("1", () => {});
  });

  it("un 401 (sesión caducada) la borra antes de ir a /login", async () => {
    await save(clientWith({ profile: { goal: "x" } }));
    const nav = vi.fn();
    await handleSessionExpired({ clear: () => {} }, nav);
    expect(nav).toHaveBeenCalledWith("/login?reason=expired");
    expect(await stored()).toBeUndefined();
  });
});

describe("al abrir con la caché guardada", () => {
  it("se pinta lo guardado y se vuelve a pedir aunque tenga menos de 30 s (la copia puede ir atrasada)", async () => {
    await save(clientWith({ profile: { goal: "guardado" } }));
    const queryFn = vi.fn(async () => ({ goal: "del servidor" }));
    function Goal() {
      const { data } = useQuery<{ goal: string }>({ queryKey: ["profile"], queryFn });
      return createElement("p", null, data?.goal ?? "…");
    }
    render(createElement(QueryProvider, null, createElement(Goal)));
    await screen.findByText("guardado");
    await screen.findByText("del servidor");
    expect(queryFn).toHaveBeenCalledTimes(1);
  });
});

describe("reintentos de las consultas", () => {
  it("solo lo pasajero (sin red o 5xx), dos veces como mucho", () => {
    expect(retryQuery(0, new TypeError("Failed to fetch"))).toBe(true);
    expect(retryQuery(0, Object.assign(new Error("503"), { status: 503 }))).toBe(true);
    expect(retryQuery(1, new Error("502"))).toBe(true);
    expect(retryQuery(2, new Error("502"))).toBe(false);
    expect(retryQuery(0, new Error("404"))).toBe(false);
    expect(retryQuery(0, Object.assign(new Error("x"), { status: 401 }))).toBe(false);
    expect(retryQuery(0, new Error("invalid_type"))).toBe(false); // dato mal formado (zod)
  });
});
