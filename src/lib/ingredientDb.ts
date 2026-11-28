import raw from "@/data/ingredients.json";
import { compact, similarity, thresholdFor, weightedDistance } from "./fuzzy";
import type { IngredientEntry, IngredientTag } from "./types";

interface RawEntry {
  name: string;
  aliases?: string[];
  role: string;
  tags?: string[];
}

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export const INGREDIENTS: IngredientEntry[] = (raw as RawEntry[]).map((e) => ({
  id: slugify(e.name),
  name: e.name,
  aliases: e.aliases ?? [],
  role: e.role,
  tags: (e.tags ?? []) as IngredientTag[],
}));

/** Bump when the database or matching logic changes, so caches invalidate. */
export const DB_VERSION = `db1-${INGREDIENTS.length}`;

interface IndexKey {
  key: string;
  label: string;
  entry: IngredientEntry;
}

const INDEX: IndexKey[] = INGREDIENTS.flatMap((entry) =>
  [entry.name, ...entry.aliases].map((label) => ({ key: compact(label), label, entry })),
);

const EXACT = new Map<string, IngredientEntry>();
for (const k of INDEX) if (!EXACT.has(k.key)) EXACT.set(k.key, k.entry);

const BY_ID = new Map(INGREDIENTS.map((e) => [e.id, e]));

export function getIngredient(id: string): IngredientEntry | undefined {
  return BY_ID.get(id);
}

export interface DbMatch {
  entry: IngredientEntry;
  score: number;
  matchedLabel: string;
}

/** Exact (normalized) lookup by name or alias. */
export function lookupExact(text: string): IngredientEntry | undefined {
  return EXACT.get(compact(text));
}

/** Best fuzzy match for a single ingredient token, or null if nothing clears the threshold. */
export function matchIngredient(text: string): DbMatch | null {
  const key = compact(text);
  if (key.length < 2) return null;
  const exact = EXACT.get(key);
  if (exact) return { entry: exact, score: 1, matchedLabel: exact.name };

  const threshold = thresholdFor(key.length);
  if (threshold >= 1) return null;

  let best: DbMatch | null = null;
  for (const k of INDEX) {
    const longest = Math.max(k.key.length, key.length);
    // Cheap length prefilter: a length gap alone already costs that many edits.
    if (Math.abs(k.key.length - key.length) > longest * (1 - threshold)) continue;
    const budget = longest * (1 - threshold);
    const d = weightedDistance(key, k.key, budget);
    if (d > budget) continue;
    const score = 1 - d / longest;
    if (!best || score > best.score) best = { entry: k.entry, score, matchedLabel: k.label };
  }
  return best && best.score >= threshold ? best : null;
}

export { similarity };
