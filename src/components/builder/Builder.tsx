"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useShelf } from "@/hooks/useShelf";
import { DEMO_PRODUCTS, DEMO_SHELF } from "@/lib/demoProducts";
import { CompatibilityResults } from "../compat/CompatibilityResults";
import { letterFor } from "../compat/rating";
import type { CompatEntry } from "../compat/types";
import { RoutineCard } from "../routine/RoutineCard";
import { IngredientEditor } from "./IngredientEditor";
import { PipelineCard } from "./PipelineCard";

type Tab = "photo" | "demo" | "type";

const TABS: [Tab, string][] = [
  ["photo", "Photo"],
  ["demo", "Demo"],
  ["type", "Paste"],
];

export function Builder() {
  const shelf = useShelf();
  const params = useSearchParams();
  const [tab, setTab] = useState<Tab>("photo");
  const [dragging, setDragging] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const demoLoaded = useRef(false);

  const { addFromUrl } = shelf;
  const loadDemoShelf = useCallback(() => {
    for (const id of DEMO_SHELF) {
      const p = DEMO_PRODUCTS.find((d) => d.id === id)!;
      addFromUrl(p.src, p.name);
    }
  }, [addFromUrl]);

  useEffect(() => {
    if (params.get("demo") && !demoLoaded.current) {
      demoLoaded.current = true;
      loadDemoShelf();
    }
  }, [params, loadDemoShelf]);

  // One letter per shelf slot, shared by the cards and the matrix.
  const letters = useMemo(() => new Map(shelf.items.map((it, i) => [it.key, letterFor(i)])), [shelf.items]);
  const compatProducts: CompatEntry[] = useMemo(
    () => shelf.results.map((r) => ({ id: r.id, letter: letters.get(r.id) ?? "?", name: r.name })),
    [shelf.results, letters],
  );

  const onFiles = (files: FileList | null) => {
    if (!files?.length) return;
    const n = shelf.addFiles(files);
    setNotice(n ? `Added ${n} photo${n > 1 ? "s" : ""}. Reading labels…` : "Those files weren’t images. Try a JPG or PNG.");
  };

  const download = async () => {
    if (!cardRef.current) return;
    setDownloading(true);
    try {
      const { toPng } = await import("html-to-image");
      const bg = getComputedStyle(document.body).backgroundColor;
      const url = await toPng(cardRef.current, { pixelRatio: 2, backgroundColor: bg, cacheBust: true });
      const a = document.createElement("a");
      a.href = url;
      a.download = "shelf-routine.png";
      a.click();
      setNotice("Routine saved as PNG.");
    } catch {
      setNotice("Couldn’t create the image in this browser. Try taking a screenshot instead.");
    } finally {
      setDownloading(false);
    }
  };

  const doneCount = shelf.results.length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <header className="border-b border-ink pb-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-ink py-2">
          <span className="eyebrow">Compatibility check</span>
          <span className="label">Runs in your browser · Nothing uploaded</span>
        </div>
        <h1 className="mt-6 text-4xl font-bold leading-[1.02] sm:text-5xl">What’s on your shelf?</h1>
        <p className="mt-3 max-w-xl text-muted">
          Add at least two products. Shelf reads each ingredient list and checks every pair for clashes.
        </p>
      </header>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,380px)_1fr]">
        {/* Add products */}
        <section className="h-fit border border-ink bg-surface lg:sticky lg:top-24" aria-labelledby="add-heading">
          <h2 id="add-heading" className="border-b border-ink px-4 py-2.5 font-mono text-xs font-bold uppercase tracking-label">
            Add a product
          </h2>
          <div role="tablist" aria-label="How to add products" className="grid grid-cols-3 border-b border-ink">
            {TABS.map(([id, label], i) => (
              <button
                key={id}
                role="tab"
                id={`tab-${id}`}
                aria-selected={tab === id}
                aria-controls={`panel-${id}`}
                onClick={() => setTab(id)}
                className={`min-h-[44px] font-mono text-xs uppercase tracking-label transition-colors ${i ? "border-l border-ink" : ""} ${
                  tab === id ? "bg-ink text-bg" : "text-muted hover:bg-surface-2 hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="p-4">
            {tab === "photo" && (
              <div id="panel-photo" role="tabpanel" aria-labelledby="tab-photo">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    onFiles(e.dataTransfer.files);
                  }}
                  className={`grid place-items-center border border-dashed px-4 py-8 text-center transition-colors ${
                    dragging ? "border-accent bg-accent-soft" : "border-ink bg-bg"
                  }`}
                >
                  <span className="grid h-12 w-12 place-items-center border border-ink text-ink">
                    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                      <path d="M3.5 7.5h4l1.5-2.5h6l1.5 2.5h4v12h-17v-12Z" strokeLinejoin="miter" />
                      <rect x="8.5" y="10" width="7" height="7" />
                    </svg>
                  </span>
                  <p className="mt-4 text-lg font-semibold">Photograph the ingredient list</p>
                  <p className="mt-1 max-w-xs text-sm text-muted">Good light, label flat and in focus. One product per photo.</p>
                  <div className="mt-5 flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                    <button type="button" className="btn-primary" onClick={() => cameraRef.current?.click()}>
                      Take a photo
                    </button>
                    <button type="button" className="btn-ghost" onClick={() => fileRef.current?.click()}>
                      Choose photos
                    </button>
                  </div>
                  <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
                  <input ref={fileRef} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
                </div>
                <p className="mt-3 font-mono text-[11px] leading-relaxed text-muted">
                  First scan downloads the English OCR model (~10 MB), cached after that. Re-scanning the same photo is instant.
                </p>
              </div>
            )}

            {tab === "demo" && (
              <div id="panel-demo" role="tabpanel" aria-labelledby="tab-demo">
                <button type="button" className="btn-primary w-full" onClick={loadDemoShelf}>
                  Load demo shelf (6 products)
                </button>
                <p className="mt-3 text-sm text-muted">Or add single sample labels. These are real photos run through the same OCR.</p>
                <ul className="mt-3 grid grid-cols-2 border-l border-t border-line">
                  {DEMO_PRODUCTS.map((p) => (
                    <li key={p.id} className="border-b border-r border-line">
                      <button
                        type="button"
                        onClick={() => addFromUrl(p.src, p.name)}
                        className="flex w-full items-center gap-2 p-2 text-left transition-colors hover:bg-surface-2"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.src} alt="" className="h-12 w-9 shrink-0 border border-line object-cover" loading="lazy" />
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-semibold">{p.name}</span>
                          <span className="block truncate font-mono text-[10px] uppercase tracking-wider text-muted">{p.kind}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {tab === "type" && (
              <div id="panel-type" role="tabpanel" aria-labelledby="tab-type">
                <IngredientEditor
                  submitLabel="Add to shelf"
                  onSubmit={(name, text) => {
                    shelf.addManual(name, text);
                    setNotice("Added. Analysing your ingredient list…");
                  }}
                />
              </div>
            )}
          </div>

          <p className="sr-only" aria-live="polite">
            {notice}
          </p>
        </section>

        {/* Shelf */}
        <section aria-labelledby="shelf-heading" className="min-w-0">
          <div className="flex items-baseline justify-between gap-4 border-b border-ink pb-2">
            <h2 id="shelf-heading" className="text-2xl font-bold sm:text-3xl">
              Your shelf <span className="font-mono text-base font-normal text-muted">({shelf.items.length})</span>
            </h2>
            {shelf.items.length > 0 && (
              <button
                type="button"
                onClick={shelf.clear}
                className="min-h-[44px] px-2 font-mono text-xs uppercase tracking-label text-muted hover:text-ink"
              >
                Clear all
              </button>
            )}
          </div>

          {shelf.items.length === 0 ? (
            <div className="mt-4 border border-dashed border-ink p-8 text-center">
              <p className="label">0 products</p>
              <p className="mt-3 text-xl font-semibold">Nothing on the shelf yet</p>
              <p className="mt-2 text-sm text-muted">Add a photo, pick a demo product, or paste an ingredient list.</p>
              <button type="button" className="btn-ghost mt-5" onClick={() => { setTab("demo"); loadDemoShelf(); }}>
                Try the demo shelf
              </button>
            </div>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {shelf.items.map((item) => (
                <PipelineCard
                  key={item.key}
                  item={item}
                  letter={letters.get(item.key)}
                  onRemove={() => shelf.remove(item.key)}
                  onType={(t) => shelf.setType(item.key, t)}
                  onRename={(n) => shelf.rename(item.key, n)}
                  onRetry={(text, name) => shelf.retryWithText(item.key, text, name)}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Compatibility results */}
      <section className="mt-14" aria-labelledby="results-heading">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 id="results-heading" className="text-2xl font-bold sm:text-3xl">
            Compatibility
          </h2>
          <span className="label">Layering in the same routine</span>
        </div>
        <CompatibilityResults products={compatProducts} pairs={shelf.pairs} pending={shelf.pendingCount} />
      </section>

      {/* Routine (unchanged, below the results) */}
      {shelf.routine && doneCount > 0 && (
        <section className="mt-14" aria-labelledby="routine-heading">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-ink pb-3">
            <div>
              <h2 id="routine-heading" className="text-2xl font-bold sm:text-3xl">
                Suggested routine
              </h2>
              <p className="label mt-2" aria-live="polite">
                {shelf.pending ? "Updating as more labels are read…" : `Built from ${doneCount} product${doneCount > 1 ? "s" : ""}`}
              </p>
            </div>
            <button type="button" className="btn-ghost" onClick={download} disabled={downloading}>
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M10 3v10m0 0-4-4m4 4 4-4M4 16h12" />
              </svg>
              {downloading ? "Preparing…" : "Download PNG"}
            </button>
          </div>
          <RoutineCard ref={cardRef} routine={shelf.routine} />
        </section>
      )}
    </div>
  );
}
