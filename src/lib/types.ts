export const PRODUCT_TYPES = [
  "cleanser",
  "toner",
  "serum",
  "treatment",
  "moisturizer",
  "oil",
  "spf",
] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

export const ACTIVE_TAGS = [
  "retinoid",
  "aha",
  "bha",
  "pha",
  "vitamin-c",
  "niacinamide",
  "benzoyl-peroxide",
  "azelaic-acid",
] as const;
export type ActiveTag = (typeof ACTIVE_TAGS)[number];

export type IngredientTag =
  | ActiveTag
  | "uv-filter"
  | "surfactant"
  | "fragrance"
  | "essential-oil"
  | "drying-alcohol";

export interface IngredientEntry {
  id: string;
  name: string;
  aliases: string[];
  role: string;
  tags: IngredientTag[];
}

export interface MatchedIngredient {
  /** Text as it appeared on the label (after cleanup). */
  raw: string;
  id: string;
  name: string;
  role: string;
  tags: IngredientTag[];
  /** 0..1 similarity of the fuzzy match. */
  score: number;
  /** 0-based position in the extracted list. */
  position: number;
}

export interface ExtractionResult {
  ingredients: MatchedIngredient[];
  unmatched: string[];
  /** True when an "Ingredients:" header was located. */
  headerFound: boolean;
}

export interface TypeDetection {
  type: ProductType;
  confidence: number;
  evidence: string[];
}

export interface ActivesResult {
  actives: ActiveTag[];
  /** Which ingredients triggered each active tag. */
  sources: Partial<Record<ActiveTag, string[]>>;
  hasFragrance: boolean;
  hasEssentialOil: boolean;
  spf: number | null;
}

export interface ProductAnalysis {
  id: string;
  name: string;
  source: "ocr" | "manual" | "cache";
  ocrText: string;
  ocrConfidence: number | null;
  type: ProductType;
  typeConfidence: number;
  typeEvidence: string[];
  ingredients: MatchedIngredient[];
  unmatched: string[];
  headerFound: boolean;
  actives: ActiveTag[];
  activeSources: Partial<Record<ActiveTag, string[]>>;
  hasFragrance: boolean;
  hasEssentialOil: boolean;
  spf: number | null;
}

export type StageId = "ocr" | "type" | "ingredients" | "actives";

export type PipelineEvent =
  | { kind: "stage-start"; stage: StageId }
  | { kind: "stage-progress"; stage: StageId; progress: number; message?: string }
  | { kind: "stage-done"; stage: StageId; summary: string; cached?: boolean }
  | { kind: "done"; result: ProductAnalysis }
  | { kind: "error"; stage: StageId; message: string };
