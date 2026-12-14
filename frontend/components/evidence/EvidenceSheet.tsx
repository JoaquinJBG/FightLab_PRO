"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { useRule } from "@/lib/hooks";
import { asGrade, GRADE_COLOR, pickRuleText, userFacingRuleText } from "@/lib/evidence";
import type { EvidenceSource } from "@/lib/schemas";

function sourceHref(s: EvidenceSource): string | null {
  if (s.doi) return `https://doi.org/${s.doi}`;
  return s.url || null;
}

/** Hoja inferior con la regla, a quién se aplica, dónde no está claro y sus fuentes.
 *
 * Va en un portal a `document.body`: el chip suele estar dentro de una tarjeta `.glass`, y su
 * `backdrop-filter` hace de bloque contenedor de los `position: fixed` de dentro. Sin el portal la
 * hoja se pintaba dentro de la tarjeta, transparente y con «Cerrar» fuera de la pantalla.
 * Superficie opaca por encima de la barra de pestañas, cabecera fija con «Cerrar» y el contenido
 * con su propio scroll. Escape o tocar fuera también la cierran. */
export function EvidenceSheet({ ruleKey, onClose }: { ruleKey: string; onClose: () => void }) {
  const t = useTranslations("evidence");
  const locale = useLocale();
  const titleId = useId();
  const closeBtn = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  const { data: rule, isLoading, isError } = useRule(ruleKey);
  const text = rule ? pickRuleText(rule, locale) : null;
  const grade = asGrade(rule?.grade);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    // La página de detrás no se desplaza mientras la hoja está abierta.
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      opener?.focus?.();
    };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center" data-testid="evidence-overlay">
      <div className="absolute inset-0 bg-black/70" aria-hidden="true" data-testid="evidence-backdrop" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="evidence-sheet"
        className="relative flex max-h-[85dvh] w-full max-w-xl flex-col rounded-t-3xl border border-b-0 bg-surface shadow-2xl"
        style={{ borderColor: "var(--fl-line-strong)" }}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b px-5 py-3" style={{ borderColor: "var(--fl-line)" }}>
          <h2 id={titleId} className="t-label text-muted">{t("title")}</h2>
          <button ref={closeBtn} type="button" data-testid="evidence-close" onClick={onClose} className="btn btn-outline btn-sm">
            {t("close")}
          </button>
        </div>

        <div className="safe-bottom min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-3 pb-5">
          {isLoading && <p className="t-body text-muted">{t("loading")}</p>}
          {isError && <p className="t-body text-bad">{t("error")}</p>}

          {rule && text && (
            <div>
              <h3 className="t-title text-lg text-ink">{text.heading}</h3>
              <p className="t-label mt-1" style={{ color: grade ? GRADE_COLOR[grade] : undefined }}>
                {grade ? t(`grade.${grade}`) : t("grade.none")}
              </p>
              {text.label && (
                <p data-testid="translation-label" className="t-label mt-1 text-warn">
                  {t(`label.${text.label}`)}
                </p>
              )}
              <p data-testid="rule-text" className="t-body mt-3 whitespace-pre-line text-ink">{userFacingRuleText(text.rule_text)}</p>

              {text.applies_to && (
                <section className="mt-4">
                  <h4 className="t-label text-muted">{t("appliesTo")}</h4>
                  <p className="t-body mt-1 whitespace-pre-line text-ink">{text.applies_to}</p>
                </section>
              )}
              {text.conflicts && (
                <section className="mt-4">
                  <h4 className="t-label text-muted">{t("unclear")}</h4>
                  <p className="t-body mt-1 whitespace-pre-line text-ink">{userFacingRuleText(text.conflicts)}</p>
                </section>
              )}

              <section className="mt-4">
                <h4 className="t-label text-muted">{t("sources")}</h4>
                <ul className="t-body mt-1 space-y-2 break-words text-ink">
                  {rule.sources.map((s) => {
                    const href = sourceHref(s);
                    return (
                      <li key={s.sid}>
                        <span className="text-muted">{s.sid}</span> {s.citation}{" "}
                        {href && (
                          <a href={href} target="_blank" rel="noopener noreferrer" className="text-neon underline">
                            {s.doi ? `DOI ${s.doi}` : t("link")}
                          </a>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
