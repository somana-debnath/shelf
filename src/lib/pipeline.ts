import { ACTIVE_LABELS, tagActives } from "./actives";
import { guessName } from "./analyze";
import { extractIngredients, findIngredientSection } from "./extract";
import { detectProductType } from "./productType";
import type { PipelineEvent, ProductAnalysis, ProductType, StageId } from "./types";

export const PIPELINE_VERSION = "p1";

export interface OcrResult {
  text: string;
  confidence: number | null;
}

export type OcrFn = (
  image: Blob,
  onProgress: (progress: number, message?: string) => void,
) => Promise<OcrResult>;

export interface PipelineCache {
  get(key: string): Promise<ProductAnalysis | null>;
  set(key: string, value: ProductAnalysis): Promise<void>;
}

export interface PipelineDeps {
  ocr?: OcrFn;
  hash?: (image: Blob) => Promise<string>;
  cache?: PipelineCache;
  /** Small pause between stages so the UI can animate each one in. 0 in tests. */
  paceMs?: number;
}

export interface PipelineInput {
  id: string;
  image?: Blob;
  /** Manual fallback: an ingredient list typed or pasted by the user. */
  text?: string;
  name?: string;
  typeOverride?: ProductType;
}

const sleep = (ms: number) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());

/**
 * Bridge a callback-style progress reporter into the async generator so each
 * OCR progress tick is yielded to the UI as it happens.
 */
async function* withProgress<T>(
  stage: StageId,
  task: (report: (progress: number, message?: string) => void) => Promise<T>,
): AsyncGenerator<PipelineEvent, T> {
  const queue: PipelineEvent[] = [];
  let wake: (() => void) | null = null;
  let settled = false;
  let value: T | undefined;
  let failure: unknown = null;

  task((progress, message) => {
    queue.push({ kind: "stage-progress", stage, progress, message });
    wake?.();
  })
    .then(
      (v) => {
        value = v;
      },
      (e) => {
        failure = e ?? new Error("Unknown error");
      },
    )
    .finally(() => {
      settled = true;
      wake?.();
    });

  for (;;) {
    while (queue.length) yield queue.shift()!;
    if (settled) break;
    await new Promise<void>((resolve) => {
      wake = resolve;
    });
    wake = null;
  }
  if (failure) throw failure;
  return value as T;
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function errorMessage(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

/**
 * Run the four-stage pipeline for one product and stream events:
 *   1. ocr          read the label (or accept pasted text)
 *   2. type         identify cleanser / serum / moisturizer / SPF …
 *   3. ingredients  extract + fuzzy-match against the bundled database
 *   4. actives      tag retinoids, acids, vitamin C, niacinamide, BPO …
 */
export async function* runPipeline(
  input: PipelineInput,
  deps: PipelineDeps = {},
): AsyncGenerator<PipelineEvent, ProductAnalysis | null> {
  const pace = deps.paceMs ?? 0;
  const stages: StageId[] = ["ocr", "type", "ingredients", "actives"];

  // ---- Cache lookup (by image content hash) -------------------------------
  let cacheKey: string | null = null;
  if (input.image && !input.text && deps.hash && deps.cache) {
    try {
      cacheKey = await deps.hash(input.image);
      const hit = await deps.cache.get(cacheKey);
      if (hit) {
        const result: ProductAnalysis = {
          ...hit,
          id: input.id,
          name: input.name ?? hit.name,
          source: "cache",
          type: input.typeOverride ?? hit.type,
        };
        const summaries = summarize(result);
        for (const stage of stages) {
          yield { kind: "stage-start", stage };
          await sleep(pace / 3);
          yield { kind: "stage-done", stage, summary: summaries[stage], cached: true };
        }
        yield { kind: "done", result };
        return result;
      }
    } catch {
      cacheKey = null; // cache problems must never break the pipeline
    }
  }

  // ---- 1. OCR -----------------------------------------------------------------
  let text = input.text ?? "";
  let confidence: number | null = null;
  yield { kind: "stage-start", stage: "ocr" };
  if (input.text != null) {
    yield { kind: "stage-done", stage: "ocr", summary: "Using the ingredient list you entered" };
  } else {
    if (!input.image || !deps.ocr) {
      yield { kind: "error", stage: "ocr", message: "No image or OCR engine available" };
      return null;
    }
    try {
      const ocr = deps.ocr;
      const image = input.image;
      const res = yield* withProgress("ocr", (report) => ocr(image, report));
      text = res.text;
      confidence = res.confidence;
    } catch (e) {
      yield { kind: "error", stage: "ocr", message: errorMessage(e) };
      return null;
    }
    const words = text.split(/\s+/).filter(Boolean).length;
    yield {
      kind: "stage-done",
      stage: "ocr",
      summary: words
        ? `Read ${plural(words, "word")}${confidence != null ? ` · ${Math.round(confidence)}% confidence` : ""}`
        : "Couldn’t find readable text",
    };
  }
  await sleep(pace);

  // ---- 2. Product type ---------------------------------------------------------
  yield { kind: "stage-start", stage: "type" };
  const section = findIngredientSection(text);
  const extraction = extractIngredients(text);
  const detection = input.typeOverride
    ? { type: input.typeOverride, confidence: 1, evidence: ["set by you"] }
    : detectProductType(section.front, extraction.ingredients, text);
  await sleep(pace / 2);
  yield {
    kind: "stage-done",
    stage: "type",
    summary: `${capitalize(detection.type === "spf" ? "SPF" : detection.type)} · ${Math.round(detection.confidence * 100)}% sure`,
  };
  await sleep(pace);

  // ---- 3. Ingredients ----------------------------------------------------------
  yield { kind: "stage-start", stage: "ingredients" };
  await sleep(pace / 2);
  yield {
    kind: "stage-done",
    stage: "ingredients",
    summary:
      extraction.ingredients.length === 0
        ? "No ingredients recognised — try pasting the list"
        : `${plural(extraction.ingredients.length, "ingredient")} matched${
            extraction.unmatched.length ? ` · ${extraction.unmatched.length} unrecognised` : ""
          }`,
  };
  await sleep(pace);

  // ---- 4. Actives ----------------------------------------------------------------
  yield { kind: "stage-start", stage: "actives" };
  const actives = tagActives(extraction.ingredients, text);
  const result: ProductAnalysis = {
    id: input.id,
    name: input.name ?? guessName(section.headerFound ? section.front : text),
    source: input.text != null ? "manual" : "ocr",
    ocrText: text,
    ocrConfidence: confidence,
    type: detection.type,
    typeConfidence: detection.confidence,
    typeEvidence: detection.evidence,
    ingredients: extraction.ingredients,
    unmatched: extraction.unmatched,
    headerFound: extraction.headerFound,
    actives: actives.actives,
    activeSources: actives.sources,
    hasFragrance: actives.hasFragrance,
    hasEssentialOil: actives.hasEssentialOil,
    spf: actives.spf,
  };
  await sleep(pace / 2);
  yield { kind: "stage-done", stage: "actives", summary: summarize(result).actives };

  if (cacheKey && deps.cache && !input.typeOverride && result.ingredients.length) {
    try {
      await deps.cache.set(cacheKey, result);
    } catch {
      /* storage full or unavailable: ignore */
    }
  }
  yield { kind: "done", result };
  return result;
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function summarize(r: ProductAnalysis): Record<StageId, string> {
  return {
    ocr: r.source === "manual" ? "Using the ingredient list you entered" : `Read label text`,
    type: `${r.type === "spf" ? "SPF" : capitalize(r.type)} · ${Math.round(r.typeConfidence * 100)}% sure`,
    ingredients: `${plural(r.ingredients.length, "ingredient")} matched`,
    actives: r.actives.length
      ? r.actives.map((a) => ACTIVE_LABELS[a]).join(", ")
      : "No key actives — a gentle, supporting product",
  };
}

/** Drain a pipeline run and return only the final analysis (used by tests and eval). */
export async function runToCompletion(input: PipelineInput, deps: PipelineDeps = {}) {
  const events: PipelineEvent[] = [];
  let result: ProductAnalysis | null = null;
  for await (const e of runPipeline(input, deps)) {
    events.push(e);
    if (e.kind === "done") result = e.result;
  }
  return { result, events };
}
