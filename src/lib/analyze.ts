import { tagActives } from "./actives";
import { extractIngredients, findIngredientSection } from "./extract";
import { detectProductType } from "./productType";
import type { ProductAnalysis, ProductType } from "./types";

/** Guess a display name from the first meaningful lines of a label. */
export function guessName(text: string): string {
  const lines = text
    .split(/\n+/)
    .map((l) => l.replace(/[^\p{L}\p{N}%&+.' -]/gu, " ").replace(/\s+/g, " ").trim())
    .filter((l) => (l.match(/\p{L}/gu)?.length ?? 0) >= 4)
    .filter((l) => !/ingredients?|^\d+\s*(ml|g|oz)/i.test(l));
  const name = lines.slice(0, 2).join(" ").slice(0, 48).trim();
  if (!name) return "Unnamed product";
  return name
    .toLowerCase()
    .replace(/\b\p{L}/gu, (c) => c.toUpperCase())
    .replace(/\bSpf\b/g, "SPF")
    .replace(/\b(Aha|Bha|Pha)\b/g, (m) => m.toUpperCase());
}

/**
 * Synchronous text → analysis, used by the pipeline stages, the manual
 * fallback, and the evaluation harness.
 */
export function analyzeText(
  text: string,
  opts: { id: string; name?: string; typeOverride?: ProductType; source?: ProductAnalysis["source"]; ocrConfidence?: number | null },
): ProductAnalysis {
  const section = findIngredientSection(text);
  const extraction = extractIngredients(text);
  const type = detectProductType(section.front, extraction.ingredients, text);
  const actives = tagActives(extraction.ingredients, text);
  return {
    id: opts.id,
    name: opts.name ?? guessName(section.headerFound ? section.front : text),
    source: opts.source ?? "ocr",
    ocrText: text,
    ocrConfidence: opts.ocrConfidence ?? null,
    type: opts.typeOverride ?? type.type,
    typeConfidence: opts.typeOverride ? 1 : type.confidence,
    typeEvidence: opts.typeOverride ? ["set by you"] : type.evidence,
    ingredients: extraction.ingredients,
    unmatched: extraction.unmatched,
    headerFound: extraction.headerFound,
    actives: actives.actives,
    activeSources: actives.sources,
    hasFragrance: actives.hasFragrance,
    hasEssentialOil: actives.hasEssentialOil,
    spf: actives.spf,
  };
}
