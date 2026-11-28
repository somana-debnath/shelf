/**
 * Fuzzy string matching tuned for OCR output.
 *
 * Uses a weighted Levenshtein distance where substitutions between characters
 * Tesseract commonly confuses (0/o, 1/l/i, 5/s, rn/m ...) are cheap, so that
 * "Glycer1n" or "Niacinarnide" still land on the right ingredient.
 */

const CONFUSABLE: Record<string, string> = {
  "0": "o",
  o: "0",
  "1": "li",
  l: "1i",
  i: "1l",
  "5": "s",
  s: "5",
  "8": "b",
  b: "8",
  c: "eo",
  e: "c",
  u: "v",
  v: "u",
  n: "h",
  h: "n",
};

function subCost(a: string, b: string): number {
  if (a === b) return 0;
  if (CONFUSABLE[a]?.includes(b)) return 0.35;
  return 1;
}

/** Remove accents, lowercase, collapse everything non-alphanumeric to single spaces. */
export function normalize(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Same as normalize but also squeezes OCR "rn" → "m" and drops spaces. */
export function compact(input: string): string {
  return normalize(input).replace(/rn/g, "m").replace(/ /g, "");
}

/** Weighted edit distance (insert/delete = 1, substitution = 1 or 0.35 for OCR confusions). */
export function weightedDistance(a: string, b: string, maxDistance = Infinity): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = new Array<number>(b.length + 1);
  let curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a[i - 1];
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + subCost(ca, b[j - 1]),
      );
      curr[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > maxDistance) return rowMin;
    [prev, curr] = [curr, prev];
  }
  return prev[b.length];
}

/** Similarity in 0..1 based on the compacted forms of both strings. */
export function similarity(a: string, b: string): number {
  const x = compact(a);
  const y = compact(b);
  if (!x.length && !y.length) return 1;
  const longest = Math.max(x.length, y.length);
  return 1 - weightedDistance(x, y) / longest;
}

/** Minimum similarity required to accept a match, stricter for short strings. */
export function thresholdFor(length: number): number {
  if (length <= 3) return 1;
  if (length <= 6) return 0.83;
  if (length <= 10) return 0.8;
  return 0.78;
}
