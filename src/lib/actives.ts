import { ACTIVE_TAGS, type ActiveTag, type ActivesResult, type MatchedIngredient } from "./types";

export const ACTIVE_LABELS: Record<ActiveTag, string> = {
  retinoid: "Retinoid",
  aha: "AHA",
  bha: "BHA",
  pha: "PHA",
  "vitamin-c": "Vitamin C",
  niacinamide: "Niacinamide",
  "benzoyl-peroxide": "Benzoyl peroxide",
  "azelaic-acid": "Azelaic acid",
};

export const ACTIVE_BLURBS: Record<ActiveTag, string> = {
  retinoid: "Speeds up cell turnover; best at night.",
  aha: "Water-soluble exfoliating acid for texture and glow.",
  bha: "Oil-soluble acid that clears inside pores.",
  pha: "Gentle, larger-molecule exfoliating acid.",
  "vitamin-c": "Antioxidant that brightens; pairs well with SPF.",
  niacinamide: "Calms redness and supports the barrier.",
  "benzoyl-peroxide": "Kills acne bacteria; can be drying.",
  "azelaic-acid": "Targets redness, bumps and dark marks.",
};

/** Exfoliating acids for rules purposes. */
export const EXFOLIANT_TAGS: ActiveTag[] = ["aha", "bha", "pha"];

/** The stronger exfoliating acids that clash with retinoids and stack with vitamin C. */
export const STRONG_ACID_TAGS: ActiveTag[] = ["aha", "bha"];

export function tagActives(ingredients: MatchedIngredient[], text = ""): ActivesResult {
  const sources: Partial<Record<ActiveTag, string[]>> = {};
  for (const ing of ingredients) {
    for (const tag of ing.tags) {
      if ((ACTIVE_TAGS as readonly string[]).includes(tag)) {
        const t = tag as ActiveTag;
        (sources[t] ??= []).push(ing.name);
      }
    }
  }
  const actives = ACTIVE_TAGS.filter((t) => sources[t]?.length);
  const spfMatch = /\bspf\s*([0-9]{2,3})\b/i.exec(text);
  return {
    actives,
    sources,
    hasFragrance: ingredients.some((i) => i.tags.includes("fragrance")),
    hasEssentialOil: ingredients.some((i) => i.tags.includes("essential-oil")),
    spf: spfMatch ? Number(spfMatch[1]) : null,
  };
}
