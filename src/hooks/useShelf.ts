"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createLocalCache, hashBlob } from "@/lib/cache";
import { checkCompatibility } from "@/lib/compatibility";
import { ensureIngredientHeader as ensureHeader } from "@/lib/extract";
import { browserOcr } from "@/lib/ocr.browser";
import { runPipeline, type PipelineDeps } from "@/lib/pipeline";
import { buildRoutine, type RoutineProduct } from "@/lib/routine";
import { applyEvent, initialRunState, type RunState } from "@/lib/stageState";
import type { ProductAnalysis, ProductType } from "@/lib/types";

export interface ShelfItem {
  key: string;
  name?: string;
  imageUrl?: string;
  blob?: Blob;
  /** Manual fallback text; when set, OCR is skipped. */
  manualText?: string;
  run: RunState;
}

let counter = 0;
const newKey = () => `p${Date.now().toString(36)}${(counter++).toString(36)}`;

export function useShelf() {
  const [items, setItems] = useState<ShelfItem[]>([]);
  const busy = useRef(false);
  const deps = useMemo<PipelineDeps>(
    () => ({ ocr: browserOcr, hash: hashBlob, cache: createLocalCache(), paceMs: 380 }),
    [],
  );

  const update = useCallback((key: string, fn: (item: ShelfItem) => ShelfItem) => {
    setItems((prev) => prev.map((it) => (it.key === key ? fn(it) : it)));
  }, []);

  // Sequential worker: one product at a time through the pipeline, events streamed into state.
  useEffect(() => {
    if (busy.current) return;
    const next = items.find((i) => i.run.status === "queued");
    if (!next) return;
    busy.current = true;
    (async () => {
      try {
        const gen = runPipeline(
          {
            id: next.key,
            image: next.manualText != null ? undefined : next.blob,
            text: next.manualText,
            name: next.name,
          },
          deps,
        );
        for await (const event of gen) {
          update(next.key, (it) => ({ ...it, run: applyEvent(it.run, event) }));
        }
      } catch (e) {
        update(next.key, (it) => ({
          ...it,
          run: applyEvent(it.run, { kind: "error", stage: "ocr", message: e instanceof Error ? e.message : String(e) }),
        }));
      } finally {
        busy.current = false;
        // Nudge the effect to pick up the next queued item.
        setItems((prev) => [...prev]);
      }
    })();
  }, [items, deps, update]);

  const addFiles = useCallback((files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
    setItems((prev) => [
      ...prev,
      ...list.map((f) => ({
        key: newKey(),
        blob: f,
        imageUrl: URL.createObjectURL(f),
        run: initialRunState(),
      })),
    ]);
    return list.length;
  }, []);

  const addFromUrl = useCallback(async (url: string, name?: string) => {
    const key = newKey();
    setItems((prev) => [...prev, { key, name, imageUrl: url, run: { ...initialRunState(), status: "running" } }]);
    try {
      const blob = await fetch(url).then((r) => {
        if (!r.ok) throw new Error(`Couldn’t load ${url}`);
        return r.blob();
      });
      update(key, (it) => ({ ...it, blob, run: initialRunState() }));
    } catch (e) {
      update(key, (it) => ({
        ...it,
        run: applyEvent(it.run, { kind: "error", stage: "ocr", message: e instanceof Error ? e.message : String(e) }),
      }));
    }
  }, [update]);

  const addManual = useCallback((name: string, text: string) => {
    setItems((prev) => [
      ...prev,
      { key: newKey(), name: name.trim() || undefined, manualText: ensureHeader(text), run: initialRunState() },
    ]);
  }, []);

  /** Manual fallback for an existing product: re-run stages 2–4 on corrected text. */
  const retryWithText = useCallback(
    (key: string, text: string, name?: string) => {
      update(key, (it) => ({
        ...it,
        name: name?.trim() || it.name || it.run.result?.name,
        manualText: ensureHeader(text),
        run: initialRunState(),
      }));
    },
    [update],
  );

  const setType = useCallback(
    (key: string, type: ProductType) =>
      update(key, (it) =>
        it.run.result
          ? {
              ...it,
              run: {
                ...it.run,
                result: { ...it.run.result, type, typeConfidence: 1, typeEvidence: ["set by you"] },
              },
            }
          : it,
      ),
    [update],
  );

  const rename = useCallback(
    (key: string, name: string) =>
      update(key, (it) => ({
        ...it,
        name,
        run: it.run.result ? { ...it.run, result: { ...it.run.result, name } } : it.run,
      })),
    [update],
  );

  const remove = useCallback((key: string) => {
    setItems((prev) => {
      const gone = prev.find((i) => i.key === key);
      if (gone?.imageUrl?.startsWith("blob:")) URL.revokeObjectURL(gone.imageUrl);
      return prev.filter((i) => i.key !== key);
    });
  }, []);

  const clear = useCallback(() => {
    setItems((prev) => {
      prev.forEach((i) => i.imageUrl?.startsWith("blob:") && URL.revokeObjectURL(i.imageUrl));
      return [];
    });
  }, []);

  const results = useMemo(
    () => items.map((i) => i.run.result).filter((r): r is ProductAnalysis => !!r),
    [items],
  );
  const routine = useMemo(() => {
    if (!results.length) return null;
    const products: RoutineProduct[] = results.map((r) => ({
      id: r.id,
      name: r.name,
      type: r.type,
      actives: r.actives,
      hasFragrance: r.hasFragrance,
      hasEssentialOil: r.hasEssentialOil,
    }));
    return buildRoutine(products);
  }, [results]);

  /** Every pair of analysed products, rated for layering in the same routine. */
  const pairs = useMemo(() => checkCompatibility(results), [results]);

  const pendingCount = items.filter((i) => i.run.status === "queued" || i.run.status === "running").length;
  const pending = pendingCount > 0;

  return { items, results, routine, pairs, pending, pendingCount, addFiles, addFromUrl, addManual, retryWithText, setType, rename, remove, clear };
}

