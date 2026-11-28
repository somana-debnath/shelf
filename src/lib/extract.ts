import { matchIngredient } from "./ingredientDb";
import { normalize, similarity } from "./fuzzy";
import type { ExtractionResult, MatchedIngredient } from "./types";

const HEADER_WORDS = ["ingredients", "ingredient", "ingrédients", "inci"];
const STOP_WORDS = [
  "directions",
  "direction",
  "how to use",
  "warnings",
  "warning",
  "caution",
  "made in",
  "manufactured",
  "distributed",
  "store below",
  "keep out of reach",
  "for external use",
  "questions",
  "www",
  "batch",
  "exp",
  "usage",
];
/** Words that appear in "Drug Facts" panels between the active and inactive lists. */
const DRUG_FACTS_NOISE = /\b(purpose|sunscreen|uses|helps prevent sunburn)\b/gi;

interface Section {
  text: string;
  front: string;
  headerFound: boolean;
}

/** Locate the ingredient list in raw OCR text and return it plus the text above it. */
export function findIngredientSection(raw: string): Section {
  // Re-join words hyphenated across line breaks ("Glyc-\nerin"), but keep
  // hyphens in names that legitimately continue with a digit ("PEG-\n100").
  const text = raw
    .replace(/-\s*\n\s*(?=\d)/g, "-")
    .replace(/-\s*\n\s*/g, "")
    .replace(/\r/g, "");

  // Find every "Ingredients"-like header (labels with Drug Facts have both an
  // "Active ingredients" and an "Inactive ingredients" section).
  const headerRe = /([a-zà-ÿ0-9|]{4,13})\s*[:;.]?/gi;
  const headers: { index: number; end: number }[] = [];
  let match: RegExpExecArray | null;
  while ((match = headerRe.exec(text))) {
    const word = match[1].toLowerCase();
    const isHeader = HEADER_WORDS.some((h) =>
      h.length <= 4 ? word === h : similarity(word, h) >= 0.75,
    );
    if (isHeader) headers.push({ index: match.index, end: match.index + match[0].length });
  }
  if (!headers.length) return { text: cutAtStopWord(text), front: text, headerFound: false };

  const segments = headers.map((h, i) => {
    const next = headers[i + 1]?.index ?? text.length;
    return cutAtStopWord(text.slice(h.end, next));
  });
  const body = segments
    .join(",")
    .replace(/\b(in)?active\b\s*,?\s*$/gim, ",") // "Inactive" left dangling before the next header
    .replace(/\b(other|inactive|active)\s*(?=,|$)/gi, "")
    .replace(DRUG_FACTS_NOISE, ",");
  return { text: body, front: text.slice(0, headers[0].index), headerFound: true };
}

function cutAtStopWord(body: string): string {
  const lower = body.toLowerCase();
  let cut = body.length;
  for (const w of STOP_WORDS) {
    const re = new RegExp(`(^|[\\s.,;])${w.replace(/ /g, "\\s+")}\\b`, "i");
    const m = re.exec(lower);
    // Ignore stop words in the first few characters (e.g. headers) to avoid empty bodies.
    if (m && m.index > 8 && m.index < cut) cut = m.index;
  }
  return body.slice(0, cut);
}

/** Short tokens that are legitimately part of INCI names and must survive edge-stripping. */
const SHORT_KEEP = new Set([
  "pca", "edta", "peg", "ppg", "ci", "np", "ap", "eop", "ns", "as", "hpr", "lha", "sls", "egf",
  "oil", "gum", "acid", "wax", "vp", "mel", "b3", "b5", "c", "e", "and", "dna", "sd", "ii", "q10",
]);

function isEdgeJunk(token: string): boolean {
  const t = token.toLowerCase().replace(/[.,;:]+$/, "");
  if (!t) return true;
  if (/^\d{1,3}%?$/.test(t)) return false; // "20" in "Polysorbate⏎20"
  if (SHORT_KEEP.has(t)) return false;
  if (/[^a-z0-9\-/()]/.test(t)) return t.replace(/[^a-z]/g, "").length < 4; // symbols like "{Ay", "=", "|"
  return t.length <= 3;
}

/**
 * Photos of real bottles produce stray characters where texture, edges or
 * shadows meet the text column. Strip junk tokens from line edges and drop
 * lines that contain no plausible ingredient word.
 */
export function cleanOcrLines(body: string): string {
  return body
    .split("\n")
    .map((line) => {
      const tokens = line.trim().split(/\s+/).filter(Boolean);
      while (tokens.length && isEdgeJunk(tokens[0])) tokens.shift();
      while (tokens.length && isEdgeJunk(tokens[tokens.length - 1]) && !/,$/.test(tokens[tokens.length - 1])) tokens.pop();
      return tokens.join(" ");
    })
    .filter((line) => line.includes(",") || /[a-z]{5,}/i.test(line))
    .join("\n");
}

/** Clean one comma-separated token from a label. */
export function cleanToken(token: string): string {
  return token
    .replace(/\n/g, " ")
    .replace(/\(?\s*[+±]\s*\/?\s*-?\s*\)?\s*:?/g, " ") // "may contain (+/-):"
    .replace(/\bmay contain\b/gi, " ")
    .replace(/\d+(?:[.,]\d+)?\s*%/g, " ") // concentrations
    .replace(/[*†‡™®©]+/g, " ")
    .replace(/^\s*(and|&)\s+/i, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s.,:;'"`-]+|[\s.,:;'"`-]+$/g, "")
    .trim();
}

/** Split the ingredient body into candidate tokens. */
export function splitIngredients(body: string): string[] {
  return body
    .replace(/\n+/g, " ")
    .split(/,|;|•|·|\||\.\s+(?=[A-Z0-9])|\s{3,}/)
    .map(cleanToken)
    .filter((t) => /[a-z]{2,}/i.test(t) || /\bci\s*\d{5}\b/i.test(t));
}

interface TokenMatch {
  raw: string;
  id: string;
  name: string;
  role: string;
  tags: MatchedIngredient["tags"];
  score: number;
}

function toMatch(raw: string, text: string): TokenMatch | null {
  const m = matchIngredient(text);
  if (!m) return null;
  return {
    raw,
    id: m.entry.id,
    name: m.entry.name,
    role: m.entry.role,
    tags: m.entry.tags,
    score: m.score,
  };
}

/**
 * Match a single token. Tries, in order: the whole token, the token without
 * parentheses ("Aqua (Water)" → "Aqua"), the parenthetical alone, and finally
 * a word-level segmentation for when OCR dropped the commas between names.
 */
export function matchToken(token: string): TokenMatch[] {
  const whole = toMatch(token, token);
  if (whole) return [whole];

  const paren = token.match(/^(.*?)\(([^)]*)\)?(.*)$/);
  if (paren) {
    const outside = `${paren[1]} ${paren[3]}`.trim();
    const inside = paren[2].trim();
    const a = outside && toMatch(token, outside);
    if (a) return [a];
    const b = inside && toMatch(token, inside);
    if (b) return [b];
  }

  // Split on slashes for "Aqua/Water/Eau"-style dual names.
  if (token.includes("/")) {
    for (const part of token.split("/")) {
      const m = toMatch(token, part);
      if (m) return [m];
    }
  }

  return segment(token);
}

/** Dynamic-programming segmentation: find the best sequence of DB names covering the words. */
function segment(token: string): TokenMatch[] {
  const words = normalize(token.replace(/\([^)]*\)/g, " ")).split(" ").filter(Boolean);
  if (words.length < 2) return [];
  const MAX_SPAN = 7;
  const best: { score: number; parts: TokenMatch[] }[] = [{ score: 0, parts: [] }];
  for (let i = 1; i <= words.length; i++) {
    // Option: leave word i-1 unmatched.
    let cand = { score: best[i - 1].score, parts: best[i - 1].parts };
    for (let j = Math.max(0, i - MAX_SPAN); j < i; j++) {
      const span = words.slice(j, i).join(" ");
      if (span.replace(/ /g, "").length < 4) continue;
      const m = toMatch(span, span);
      if (!m) continue;
      const score = best[j].score + m.score * (i - j);
      if (score > cand.score) cand = { score, parts: [...best[j].parts, m] };
    }
    best.push(cand);
  }
  const result = best[words.length];
  // Accept when most of the token is explained…
  const chars = words.join("").length;
  const covered = result.parts.reduce((s, p) => s + p.raw.replace(/ /g, "").length, 0);
  if (covered / chars >= 0.6) return result.parts;
  // …or keep only confident, specific matches when OCR noise surrounds them.
  return result.parts.filter((p) => p.score >= 0.9 && p.raw.replace(/ /g, "").length >= 6);
}

/** Full extraction: locate list → split → fuzzy match → dedupe. */
export function extractIngredients(ocrText: string): ExtractionResult {
  const section = findIngredientSection(ocrText);
  const tokens = splitIngredients(cleanOcrLines(section.text));
  const seen = new Set<string>();
  const ingredients: MatchedIngredient[] = [];
  const unmatched: string[] = [];

  for (const token of tokens) {
    const matches = matchToken(token);
    if (!matches.length) {
      if (token.length >= 3) unmatched.push(token);
      continue;
    }
    for (const m of matches) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      ingredients.push({ ...m, position: ingredients.length });
    }
  }
  return { ingredients, unmatched, headerFound: section.headerFound };
}

/**
 * Pasted lists usually lack an "Ingredients:" header. Add one so extraction scopes correctly,
 * but keep a short leading name/type segment ("Toner.", "Gentle Night Cream") in front of it,
 * where product-type detection reads it. A leading segment that is itself an ingredient
 * ("Aqua" on its own line) stays in the list.
 */
export function ensureIngredientHeader(text: string): string {
  if (/ingredients?\s*:/i.test(text)) return text;
  const lead = /^\s*([^,\n.]{2,60})(?:\.|\n)\s*/.exec(text);
  if (lead && !matchIngredient(lead[1].trim())) {
    return `${lead[1].trim()}\nIngredients: ${text.slice(lead[0].length)}`;
  }
  return `Ingredients: ${text}`;
}
