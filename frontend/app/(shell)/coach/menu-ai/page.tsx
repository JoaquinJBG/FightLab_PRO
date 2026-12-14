"use client";

import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { AiMenuCard } from "@/components/menu/AiMenuCard";
import { displayTitle } from "@/components/common/DisplayTitle";
import { MEALS, useMenu, type MealKey } from "@/lib/menu";

/* «Menú con tu IA» vive en el Coach: la IA no ocupa pantallas de Nutrición. Al guardar se queda
   aquí para enseñar si los días cuadran, con «Ver el menú» para ir a él. */
export default function CoachMenuAiPage() {
  const t = useTranslations("coachMenuAi");
  const [savedId, setSavedId] = useState<number | null>(null);
  const state = useMenu(null);
  const [days, setDays] = useState(3);
  const [meals] = useState<MealKey[]>([...MEALS]);
  const maxDays = state.data?.max_days ?? 7;

  return (
    <div className="pt-4 pb-6">
      <Link href="/coach" className="t-label text-muted">{t("back")}</Link>
      {/* «IA» se queda en mayúsculas y no se queda sola en otra línea (displayTitle); si el
          titular no deja sitio, el selector de días baja a la línea siguiente. */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <h1 data-testid="coach-menu-ai-title" className="t-display min-w-0 text-2xl text-ink">{displayTitle(t("title"))}</h1>
        <label className="flex shrink-0 items-center gap-2">
          <span className="t-label text-muted">{t("days")}</span>
          <select data-testid="coach-menu-ai-days" value={days} onChange={(e) => setDays(Number(e.target.value))} className="field px-2 py-1.5 text-sm">
            {Array.from({ length: maxDays }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>
      <AiMenuCard days={days} meals={meals} tupper={[]} onSaved={setSavedId} />
      {savedId !== null && (
        <Link href={`/nutrition/menu?id=${savedId}`} data-testid="coach-menu-ai-open" className="btn btn-primary mt-4 w-full">{t("open")}</Link>
      )}
    </div>
  );
}
