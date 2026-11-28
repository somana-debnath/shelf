"use client";

import { useState } from "react";
import type { ShelfItem } from "@/hooks/useShelf";
import { ACTIVE_LABELS } from "@/lib/actives";
import { PRODUCT_TYPES, type ProductType } from "@/lib/types";
import { ActiveChip } from "../ActiveChip";
import { IngredientEditor } from "./IngredientEditor";
import { ReadoutLog } from "./ReadoutLog";

export const TYPE_LABEL: Record<ProductType, string> = {
  cleanser: "Cleanser",
  toner: "Toner",
  serum: "Serum",
  treatment: "Treatment",
  moisturizer: "Moisturizer",
  oil: "Face oil",
  spf: "Sunscreen (SPF)",
};

interface Props {
  item: ShelfItem;
  /** Shelf letter (A, B, C…) shared with the compatibility matrix. */
  letter?: string;
  onRemove: () => void;
  onType: (t: ProductType) => void;
  onRename: (name: string) => void;
  onRetry: (text: string, name?: string) => void;
}

const iconBtn =
  "grid h-10 w-10 shrink-0 place-items-center border-l border-ink text-ink transition-colors hover:bg-ink hover:text-bg";

/** Compact spec-sheet card for one product on the shelf. */
export function PipelineCard({ item, letter = "·", onRemove, onType, onRename, onRetry }: Props) {
  const { run } = item;
  const result = run.result;
  const [editing, setEditing] = useState(false);
  const title = result?.name ?? item.name ?? (item.manualText ? "Typed ingredient list" : "New product");
  const working = run.status === "running" || run.status === "queued";
  const statusText = run.status === "done" ? "Analysed" : run.status === "error" ? "Needs a hand" : run.status === "queued" ? "Queued" : "Reading…";
  const currentText = result ? result.ingredients.map((i) => i.name).join(", ") : "";

  return (
    <article className="border border-ink bg-surface" aria-busy={working}>
      {/* Header row: letter · type · actions */}
      <header className="flex items-stretch border-b border-ink">
        <span className="grid w-10 shrink-0 place-items-center bg-ink font-mono text-sm font-bold text-bg" aria-hidden="true">
          {letter}
        </span>
        <div className="flex min-w-0 flex-1 items-center gap-2 px-3">
          {result ? (
            <label className="relative flex min-w-0 items-center text-muted hover:text-ink">
              <span className="sr-only">Product type</span>
              <select
                value={result.type}
                onChange={(e) => onType(e.target.value as ProductType)}
                className="min-h-[40px] min-w-0 cursor-pointer appearance-none bg-transparent pr-4 font-mono text-[11px] font-medium uppercase tracking-label text-current"
              >
                {PRODUCT_TYPES.map((t) => (
                  <option key={t} value={t} className="bg-surface text-ink">
                    {TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
              <span aria-hidden="true" className="pointer-events-none absolute right-0 text-[10px]">
                ▾
              </span>
            </label>
          ) : (
            <span className="label">Type —</span>
          )}
          {result && result.typeConfidence < 0.5 && (
            <span className="font-mono text-[10px] uppercase tracking-wider text-warn" title="Not sure about the type. Please check.">
              Check
            </span>
          )}
        </div>
        {(result || run.status === "error") && (
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            aria-expanded={editing}
            className={iconBtn}
            aria-label={`Edit the ingredient list for ${title}`}
            title="Edit"
          >
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M13.5 3.5 16.5 6.5 7 16H4v-3l9.5-9.5Z" strokeLinejoin="miter" />
            </svg>
          </button>
        )}
        <button type="button" onClick={onRemove} className={iconBtn} aria-label={`Remove ${title}`} title="Remove">
          <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="m5 5 10 10M15 5 5 15" />
          </svg>
        </button>
      </header>

      {/* Name + actives */}
      <div className="flex gap-3 p-3">
        {item.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.imageUrl} alt="" className="h-14 w-10 shrink-0 border border-line object-cover" />
        )}
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 font-semibold leading-tight">{title}</h3>
          <p className={`label mt-1.5 ${run.status === "error" ? "text-bad" : ""}`} aria-live="polite">
            {statusText}
          </p>
          {result && (
            <div className="mt-2.5 flex flex-wrap gap-1">
              {result.actives.length ? (
                result.actives.map((a) => (
                  <ActiveChip key={a} tag={a} title={`${ACTIVE_LABELS[a]}: ${result.activeSources[a]?.join(", ")}`} />
                ))
              ) : (
                <span className="font-mono text-[11px] text-muted">No key actives</span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Readout: live while reading, folded away once done */}
      {working && (
        <div className="border-t border-line bg-bg px-3 py-2.5">
          <ReadoutLog run={run} />
        </div>
      )}
      {result && !working && (
        <details className="group border-t border-line">
          <summary className="flex min-h-[36px] cursor-pointer list-none items-center justify-between gap-2 px-3 font-mono text-[11px] uppercase tracking-wider text-muted hover:text-ink">
            <span>
              Readout · {result.ingredients.length} ingredients
              {result.unmatched.length > 0 && ` · ${result.unmatched.length} unmatched`}
            </span>
            <span aria-hidden="true" className="transition-transform group-open:rotate-90">
              ›
            </span>
          </summary>
          <div className="space-y-3 border-t border-line bg-bg px-3 py-2.5">
            <ReadoutLog run={run} />
            <p className="font-mono text-[11px] leading-relaxed text-muted">
              <span className="text-ink">INCI:</span> {currentText || "—"}
            </p>
            {result.unmatched.length > 0 && (
              <p className="font-mono text-[11px] leading-relaxed text-muted">
                <span className="text-ink">Unmatched:</span> {result.unmatched.slice(0, 8).join(", ")}
                {result.unmatched.length > 8 ? "…" : ""}
              </p>
            )}
          </div>
        </details>
      )}

      {run.status === "error" && !editing && (
        <div className="border-t border-line p-3">
          <div className="mb-3">
            <ReadoutLog run={run} />
          </div>
          <p className="text-sm text-bad">We couldn’t read this one. You can type or paste the ingredient list instead.</p>
          <button type="button" onClick={() => setEditing(true)} className="btn-ghost mt-3 w-full">
            Type the ingredient list
          </button>
        </div>
      )}

      {editing && (
        <div className="border-t border-ink bg-bg p-3">
          <IngredientEditor
            initialName={result?.name ?? item.name ?? ""}
            initialText={currentText}
            submitLabel={result ? "Save" : "Analyse"}
            onCancel={() => setEditing(false)}
            onSubmit={(name, text) => {
              setEditing(false);
              // Name-only edits don't need the pipeline again.
              if (result && text.trim() === currentText) onRename(name.trim() || result.name);
              else onRetry(text, name);
            }}
          />
        </div>
      )}
    </article>
  );
}
