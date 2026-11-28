import { normalize, similarity, thresholdFor } from "./fuzzy";
import { PRODUCT_TYPES, type MatchedIngredient, type ProductType, type TypeDetection } from "./types";

/** Keyword → weight per product type. Multi-word keywords are matched as phrases. */
const KEYWORDS: Record<ProductType, [string, number][]> = {
  cleanser: [
    ["cleanser", 4],
    ["cleansing", 4],
    ["face wash", 4],
    ["facial wash", 4],
    ["wash", 2],
    ["foaming", 2],
    ["foam", 1.5],
    ["micellar", 3],
  ],
  toner: [
    ["toner", 4],
    ["tonic", 3],
    ["toning", 3],
    ["exfoliating liquid", 3],
    ["mist", 2],
  ],
  serum: [
    ["serum", 4],
    ["ampoule", 4],
    ["booster", 2],
    ["concentrate", 2],
    ["drops", 2],
    ["essence", 2],
    ["emulsion", 1],
  ],
  treatment: [
    ["spot treatment", 5],
    ["treatment", 3],
    ["spot", 2],
    ["blemish", 2],
    ["acne", 2],
    ["targeted", 1.5],
    ["gel", 1],
  ],
  moisturizer: [
    ["moisturizer", 4],
    ["moisturiser", 4],
    ["moisturizing", 3],
    ["moisturising", 3],
    ["cream", 3],
    ["lotion", 3],
    ["balm", 2.5],
    ["gel cream", 3],
    ["night cream", 4],
    ["hydrator", 2],
  ],
  oil: [
    ["face oil", 5],
    ["facial oil", 5],
    ["oil", 2],
  ],
  spf: [
    ["spf", 5],
    ["sunscreen", 5],
    ["sun screen", 5],
    ["broad spectrum", 4],
    ["uva", 2],
    ["uvb", 2],
    ["sun", 1.5],
    ["pa", 0.5],
  ],
};

function phraseScore(words: string[], phrase: string): boolean {
  const parts = phrase.split(" ");
  outer: for (let i = 0; i + parts.length <= words.length; i++) {
    for (let k = 0; k < parts.length; k++) {
      const w = words[i + k];
      const p = parts[k];
      const ok = p.length <= 4 ? w === p : similarity(w, p) >= Math.max(0.8, thresholdFor(p.length));
      if (!ok) continue outer;
    }
    return true;
  }
  return false;
}

/**
 * Score each product type from keywords on the front of the label plus
 * signals from the ingredient list (UV filters, surfactants up top, oil-only formulas).
 */
export function detectProductType(
  frontText: string,
  ingredients: MatchedIngredient[],
  fullText = frontText,
): TypeDetection {
  const scores = Object.fromEntries(PRODUCT_TYPES.map((t) => [t, 0])) as Record<ProductType, number>;
  const evidence: Record<ProductType, string[]> = Object.fromEntries(
    PRODUCT_TYPES.map((t) => [t, []]),
  ) as unknown as Record<ProductType, string[]>;

  const words = normalize(frontText).split(" ").filter(Boolean);
  for (const type of PRODUCT_TYPES) {
    for (const [kw, weight] of KEYWORDS[type]) {
      if (phraseScore(words, kw)) {
        scores[type] += weight;
        evidence[type].push(`label says “${kw}”`);
      }
    }
  }
  // "cleansing oil" / "cleansing balm" are cleansers, not oils/moisturizers.
  if (scores.cleanser >= 4) {
    scores.oil = Math.max(0, scores.oil - 2);
    scores.moisturizer = Math.max(0, scores.moisturizer - 2.5);
  }

  const spfMatch = /\bspf\s*([0-9]{2,3})\b/i.exec(fullText);
  if (spfMatch && !/spf/i.test(frontText)) {
    scores.spf += 4;
    evidence.spf.push(`SPF ${spfMatch[1]} on label`);
  }

  const uvFilters = ingredients.filter((i) => i.tags.includes("uv-filter"));
  if (uvFilters.length >= 2 || (uvFilters.length === 1 && uvFilters[0].position < 6)) {
    scores.spf += 3 + uvFilters.length;
    evidence.spf.push(`${uvFilters.length} UV filter${uvFilters.length > 1 ? "s" : ""}`);
  }

  const topSurfactants = ingredients.filter((i) => i.tags.includes("surfactant") && i.position < 6);
  if (topSurfactants.length) {
    scores.cleanser += 2 + topSurfactants.length;
    evidence.cleanser.push(`surfactants high in the list`);
  }

  const first = ingredients.slice(0, 4);
  const hasWater = ingredients.some((i) => i.id === "water");
  // An explicit "serum"/"cream"/… on the label beats the oil-blend heuristic.
  const explicitOther = PRODUCT_TYPES.some((t) => t !== "oil" && scores[t] >= 4);
  if (!explicitOther && first.length >= 2 && !hasWater && first.filter((i) => i.role === "oil" || i.role === "emollient").length >= 2) {
    const anyEmulsifier = ingredients.some((i) => i.role === "emulsifier" && i.position < 6);
    if (anyEmulsifier) {
      scores.cleanser += 1;
    } else {
      scores.oil += 2.5;
      evidence.oil.push("anhydrous oil blend");
    }
  }

  const bpo = ingredients.find((i) => i.tags.includes("benzoyl-peroxide") || i.id === "adapalene");
  if (bpo && bpo.position < 4) {
    scores.treatment += 2;
    evidence.treatment.push(`${bpo.name} high in the list`);
  }

  const ranked = [...PRODUCT_TYPES].sort((a, b) => scores[b] - scores[a]);
  const top = ranked[0];
  const total = PRODUCT_TYPES.reduce((s, t) => s + scores[t], 0);
  if (scores[top] === 0) {
    return { type: "serum", confidence: 0.15, evidence: ["no clear signal — defaulted to serum"] };
  }
  return {
    type: top,
    confidence: Math.min(0.99, scores[top] / (total || 1)),
    evidence: evidence[top],
  };
}
