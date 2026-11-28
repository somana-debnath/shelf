import { ACTIVE_LABELS, EXFOLIANT_TAGS, STRONG_ACID_TAGS } from "./actives";
import type { ActiveTag } from "./types";

/**
 * Pairwise compatibility: "is it okay to layer these two in the same routine?"
 *
 * This is independent of how buildRoutine schedules products. The routine builder may
 * work around a clash (alternate nights, AM/PM split), but the pair is still rated on
 * what happens if you layer them.
 */

export type Rating = "works-well" | "use-apart" | "avoid";

export const RATING_RANK: Record<Rating, number> = { "works-well": 0, "use-apart": 1, avoid: 2 };

/** The slice of a product the compatibility check needs. ProductAnalysis satisfies it. */
export interface CompatProduct {
  id: string;
  name: string;
  actives: ActiveTag[];
  /** Which ingredients triggered each active tag (ProductAnalysis.activeSources). Used to explain a rating. */
  activeSources?: Partial<Record<ActiveTag, string[]>>;
  /** Matched ingredients, used for supporting ingredients that aren't actives (e.g. ceramides). */
  ingredients?: { name?: string; role: string }[];
}

/** One side of a pair rule: the product has any of these active tags, or an ingredient with one of these roles. */
export interface Side {
  tags: ActiveTag[];
  roles?: string[];
}

/** The ingredients in `p` that satisfy `side`, or null if it doesn't match. */
function evidence(side: Side, p: CompatProduct): string[] | null {
  const found: string[] = [];
  for (const t of side.tags) {
    if (p.actives.includes(t)) found.push(...(p.activeSources?.[t]?.length ? p.activeSources[t]! : [ACTIVE_LABELS[t]]));
  }
  for (const role of side.roles ?? []) {
    for (const ing of p.ingredients ?? []) if (ing.role === role) found.push(ing.name ?? role);
  }
  return found.length ? [...new Set(found)] : null;
}

export interface PairRule {
  id: string;
  rating: Rating;
  /** One plain-language line shown next to the pair. */
  reason: string;
  /** The rule fires when one product matches the first side and the other matches the second. */
  sides: [Side, Side];
  /** Longer explanation used by the routine builder's flag for the same interaction. */
  flagReason?: string;
}

const retinoid: Side = { tags: ["retinoid"] };
const strongAcid: Side = { tags: STRONG_ACID_TAGS };
const exfoliant: Side = { tags: EXFOLIANT_TAGS };
const bpo: Side = { tags: ["benzoyl-peroxide"] };
const vitC: Side = { tags: ["vitamin-c"] };
const niacinamide: Side = { tags: ["niacinamide"] };
const barrierSupport: Side = { tags: ["niacinamide"], roles: ["ceramide"] };

/** Pair rules, keyed by id. Order within a rating decides which reason wins a tie. */
export const PAIR_RULES = {
  retinoidAcid: {
    id: "retinoid-acid",
    rating: "avoid",
    reason: "Both speed up skin turnover. Layered, they cause redness and peeling. Alternate nights.",
    sides: [retinoid, strongAcid],
    flagReason:
      "Both speed up skin turnover. Layered together they often cause redness, peeling and a damaged barrier. Use them on alternate nights.",
  },
  retinoidBpo: {
    id: "retinoid-bpo",
    rating: "avoid",
    reason: "Benzoyl peroxide can break down retinoids, and together they're very drying.",
    sides: [retinoid, bpo],
    flagReason:
      "Benzoyl peroxide can break down some retinoids (like tretinoin and retinol) and the pair is very drying. Use BPO in the morning and the retinoid at night.",
  },
  vitcBpo: {
    id: "vitc-bpo",
    rating: "avoid",
    reason: "Benzoyl peroxide is an oxidiser and cancels out vitamin C.",
    sides: [vitC, bpo],
    flagReason:
      "Benzoyl peroxide is an oxidiser and can cancel out vitamin C. Keep them at different times of day.",
  },
  multiRetinoid: {
    id: "multi-retinoid",
    rating: "avoid",
    reason: "Two retinoids don't work twice as well. They mostly double the irritation.",
    sides: [retinoid, retinoid],
    flagReason:
      "Two retinoid products don’t work twice as well — they mostly double the irritation. Pick one.",
  },
  vitcAcid: {
    id: "vitc-acid",
    rating: "use-apart",
    reason: "Both are low pH and can sting when stacked. Try separate routines.",
    sides: [vitC, strongAcid],
    flagReason:
      "Both are low-pH. Stacked, they can sting sensitive skin. If you notice irritation, use them at different times.",
  },
  multiAcid: {
    id: "multi-acid",
    rating: "use-apart",
    reason: "Two exfoliating acids raise the risk of over-exfoliation. Alternate them.",
    sides: [exfoliant, exfoliant],
    flagReason:
      "More than one acid product in the same routine raises the risk of over-exfoliation. One is usually enough; alternate the rest.",
  },
  retinoidSupport: {
    id: "retinoid-support",
    rating: "works-well",
    reason: "Niacinamide and ceramides support the barrier and buffer retinoid dryness.",
    sides: [retinoid, barrierSupport],
  },
  niacinamideVitc: {
    id: "niacinamide-vitc",
    rating: "works-well",
    reason: "An old myth says these cancel out. Modern formulas layer fine.",
    sides: [niacinamide, vitC],
    flagReason:
      "An old myth says they cancel out. Modern formulas work well layered — keep both if your skin is happy.",
  },
} satisfies Record<string, PairRule>;

const RULE_LIST: PairRule[] = Object.values(PAIR_RULES);

export const NO_CONFLICT_REASON = "No known clash between these ingredients.";

export interface PairRating {
  rating: Rating;
  reason: string;
  /** The rule that decided the rating, or null when nothing matched. */
  ruleId: string | null;
  /** Ingredients in each product that triggered the deciding rule (empty when nothing matched). */
  causes: { a: string[]; b: string[] };
}

export interface PairResult extends PairRating {
  a: string;
  b: string;
}

/** Ingredients behind a rule match in either orientation, or null if the rule doesn't apply. */
function match(rule: PairRule, p: CompatProduct, q: CompatProduct): PairRating["causes"] | null {
  const [x, y] = rule.sides;
  const px = evidence(x, p);
  const qy = px && evidence(y, q);
  if (px && qy) return { a: px, b: qy };
  const py = evidence(y, p);
  const qx = py && evidence(x, q);
  if (py && qx) return { a: py, b: qx };
  return null;
}

/** Rate one pair. If several rules match, the worst rating wins and its reason is used. */
export function ratePair(p: CompatProduct, q: CompatProduct): PairRating {
  let best: { rule: PairRule; causes: PairRating["causes"] } | null = null;
  for (const rule of RULE_LIST) {
    const causes = match(rule, p, q);
    if (!causes) continue;
    if (!best || RATING_RANK[rule.rating] > RATING_RANK[best.rule.rating]) best = { rule, causes };
  }
  return best
    ? { rating: best.rule.rating, reason: best.rule.reason, ruleId: best.rule.id, causes: best.causes }
    : { rating: "works-well", reason: NO_CONFLICT_REASON, ruleId: null, causes: { a: [], b: [] } };
}

/** Pairs sorted worst first (avoid, use apart, works well); ties keep their input order. */
export function sortWorstFirst<T extends { rating: Rating }>(pairs: T[]): T[] {
  return pairs
    .map((p, i) => ({ p, i }))
    .sort((x, y) => RATING_RANK[y.p.rating] - RATING_RANK[x.p.rating] || x.i - y.i)
    .map(({ p }) => p);
}

/** How many pairs fall into each rating. */
export function countRatings(pairs: { rating: Rating }[]): Record<Rating, number> {
  const out: Record<Rating, number> = { avoid: 0, "use-apart": 0, "works-well": 0 };
  for (const p of pairs) out[p.rating]++;
  return out;
}

/** Every unordered pair of products, in input order (A×B, A×C, B×C, ...). */
export function checkCompatibility(products: CompatProduct[]): PairResult[] {
  const out: PairResult[] = [];
  for (let i = 0; i < products.length; i++) {
    for (let j = i + 1; j < products.length; j++) {
      out.push({ a: products[i].id, b: products[j].id, ...ratePair(products[i], products[j]) });
    }
  }
  return out;
}
