import { EXFOLIANT_TAGS, STRONG_ACID_TAGS } from "./actives";
import { PAIR_RULES } from "./compatibility";
import type { ActiveTag, ProductType } from "./types";

/** The slice of a product analysis the routine builder needs. */
export interface RoutineProduct {
  id: string;
  name: string;
  type: ProductType;
  actives: ActiveTag[];
  hasFragrance?: boolean;
  hasEssentialOil?: boolean;
}

export type Cadence = "daily" | "alternate-a" | "alternate-b";

export interface RoutineStep {
  productId: string;
  name: string;
  type: ProductType;
  actives: ActiveTag[];
  cadence: Cadence;
  note?: string;
}

export type FlagSeverity = "conflict" | "caution" | "tip";

export interface Flag {
  id: string;
  severity: FlagSeverity;
  title: string;
  reason: string;
  when: "am" | "pm" | "both";
  productIds: string[];
}

export interface Routine {
  am: RoutineStep[];
  pm: RoutineStep[];
  flags: Flag[];
}

/** Application order: thinnest to thickest, sunscreen always last in the morning. */
export const STEP_ORDER: Record<ProductType, number> = {
  cleanser: 0,
  toner: 1,
  serum: 2,
  treatment: 3,
  moisturizer: 4,
  oil: 5,
  spf: 6,
};

export const STEP_LABEL: Record<ProductType, string> = {
  cleanser: "Cleanse",
  toner: "Tone",
  serum: "Serum",
  treatment: "Treat",
  moisturizer: "Moisturize",
  oil: "Seal",
  spf: "Protect",
};

const has = (p: { actives: ActiveTag[] }, tag: ActiveTag) => p.actives.includes(tag);
const isExfoliant = (p: { actives: ActiveTag[] }) => EXFOLIANT_TAGS.some((t) => has(p, t));
const isLeaveOn = (p: { type: ProductType }) => p.type !== "cleanser";

type Slot = "am" | "pm" | "both";

/** Decide when a product belongs, with a short human reason when it isn't "both". */
export function placeProduct(p: RoutineProduct, all: RoutineProduct[]): { slot: Slot; note?: string } {
  if (p.type === "spf") return { slot: "am", note: "Last step every morning" };
  if (!isLeaveOn(p)) return { slot: "both" };
  if (has(p, "retinoid")) return { slot: "pm", note: "Retinoids break down in sunlight" };
  if (isExfoliant(p)) return { slot: "pm", note: "Acids are best kept to the evening" };
  if (has(p, "benzoyl-peroxide")) {
    const retinoidElsewhere = all.some((o) => o.id !== p.id && isLeaveOn(o) && has(o, "retinoid"));
    return retinoidElsewhere
      ? { slot: "am", note: "Mornings, away from your retinoid" }
      : { slot: "pm" };
  }
  if (has(p, "vitamin-c")) return { slot: "am", note: "Antioxidant boost under SPF" };
  if (p.type === "oil") return { slot: "pm" };
  if (p.type === "treatment") return { slot: "pm" };
  return { slot: "both" };
}

function sortSteps(steps: RoutineStep[]): RoutineStep[] {
  const weight = (s: RoutineStep) => {
    let w = STEP_ORDER[s.type] * 10;
    // Within serums: low-pH vitamin C first, then everything else.
    if (s.type === "serum" && s.actives.includes("vitamin-c")) w -= 2;
    // Alternating steps sit together, Night A before Night B.
    if (s.cadence === "alternate-a") w += 0.1;
    if (s.cadence === "alternate-b") w += 0.2;
    return w;
  };
  return steps
    .map((s, i) => ({ s, i }))
    .sort((a, b) => weight(a.s) - weight(b.s) || a.i - b.i)
    .map(({ s }) => s);
}

/** Build AM and PM routines in order, resolve what can be resolved, then evaluate the rules. */
export function buildRoutine(products: RoutineProduct[]): Routine {
  const am: RoutineStep[] = [];
  const pm: RoutineStep[] = [];

  for (const p of products) {
    const { slot, note } = placeProduct(p, products);
    const step: RoutineStep = {
      productId: p.id,
      name: p.name,
      type: p.type,
      actives: p.actives,
      cadence: "daily",
      note,
    };
    if (slot === "am" || slot === "both") am.push({ ...step });
    if (slot === "pm" || slot === "both") pm.push({ ...step });
  }

  // Resolution: a leave-on retinoid and a leave-on exfoliating acid in the same
  // evening get split onto alternating nights (night A / night B).
  const pmRetinoids = pm.filter((s) => isLeaveOn(s) && has(s, "retinoid") && !isExfoliant(s));
  const pmAcids = pm.filter((s) => isLeaveOn(s) && isExfoliant(s) && !has(s, "retinoid"));
  if (pmRetinoids.length && pmAcids.length) {
    for (const s of pmRetinoids) {
      s.cadence = "alternate-a";
      s.note = "Night A — alternate with your acid";
    }
    for (const s of pmAcids) {
      s.cadence = "alternate-b";
      s.note = "Night B — alternate with your retinoid";
    }
  }

  const routine = { am: sortSteps(am), pm: sortSteps(pm), flags: [] as Flag[] };
  routine.flags = evaluateRules(routine, products);
  return routine;
}

/** Steps that are on the face together on a given night/morning. */
function togetherSets(steps: RoutineStep[]): RoutineStep[][] {
  const daily = steps.filter((s) => s.cadence === "daily");
  const a = steps.filter((s) => s.cadence === "alternate-a");
  const b = steps.filter((s) => s.cadence === "alternate-b");
  if (!a.length && !b.length) return [daily];
  return [[...daily, ...a], [...daily, ...b]];
}

const SEVERITY_RANK: Record<FlagSeverity, number> = { conflict: 0, caution: 1, tip: 2 };

/**
 * The rules engine. Pure: takes a built routine and returns flags with
 * short, plain-language reasons. Ordered by severity.
 */
export function evaluateRules(routine: Routine, products: RoutineProduct[]): Flag[] {
  const flags = new Map<string, Flag>();
  const add = (f: Flag) => {
    if (!flags.has(f.id)) flags.set(f.id, f);
  };
  const ids = (steps: RoutineStep[]) => [...new Set(steps.map((s) => s.productId))];

  for (const when of ["am", "pm"] as const) {
    const steps = routine[when];
    const label = when === "am" ? "morning" : "evening";

    for (const set of togetherSets(steps)) {
      const leaveOn = set.filter(isLeaveOn);
      const retinoids = leaveOn.filter((s) => has(s, "retinoid"));
      const acids = leaveOn.filter(isExfoliant);
      const bpo = leaveOn.filter((s) => has(s, "benzoyl-peroxide"));
      const vitC = leaveOn.filter((s) => has(s, "vitamin-c"));
      const strongAcids = leaveOn.filter((s) => STRONG_ACID_TAGS.some((t) => has(s, t)));

      // Retinoid + AHA/BHA on the same night, across different products.
      const mixedPairs = retinoids.some((r) => strongAcids.some((a) => a.productId !== r.productId));
      if (mixedPairs) {
        add({
          id: `retinoid-acid-${when}`,
          severity: "conflict",
          title: `Retinoid + exfoliating acid in the same ${label}`,
          reason: PAIR_RULES.retinoidAcid.flagReason,
          when,
          productIds: ids([...retinoids, ...strongAcids]),
        });
      }

      if (retinoids.length && bpo.some((b) => !retinoids.some((r) => r.productId === b.productId))) {
        add({
          id: `retinoid-bpo-${when}`,
          severity: "conflict",
          title: "Retinoid + benzoyl peroxide together",
          reason: PAIR_RULES.retinoidBpo.flagReason,
          when,
          productIds: ids([...retinoids, ...bpo]),
        });
      }

      if (vitC.length && bpo.some((b) => !vitC.some((v) => v.productId === b.productId))) {
        add({
          id: `vitc-bpo-${when}`,
          severity: "caution",
          title: "Vitamin C + benzoyl peroxide",
          reason: PAIR_RULES.vitcBpo.flagReason,
          when,
          productIds: ids([...vitC, ...bpo]),
        });
      }

      if (vitC.length && strongAcids.some((a) => !vitC.some((v) => v.productId === a.productId))) {
        add({
          id: `vitc-acid-${when}`,
          severity: "caution",
          title: "Vitamin C + exfoliating acid",
          reason: PAIR_RULES.vitcAcid.flagReason,
          when,
          productIds: ids([...vitC, ...strongAcids]),
        });
      }

      const acidProducts = new Set(acids.map((a) => a.productId));
      if (acidProducts.size >= 2) {
        add({
          id: `multi-acid-${when}`,
          severity: "caution",
          title: "Several exfoliants at once",
          reason: PAIR_RULES.multiAcid.flagReason,
          when,
          productIds: [...acidProducts],
        });
      }

      const retinoidProducts = new Set(retinoids.map((r) => r.productId));
      if (retinoidProducts.size >= 2) {
        add({
          id: `multi-retinoid-${when}`,
          severity: "caution",
          title: "Doubling up on retinoids",
          reason: PAIR_RULES.multiRetinoid.flagReason,
          when,
          productIds: [...retinoidProducts],
        });
      }
    }

    // Single formulas that combine a retinoid and an acid.
    for (const s of steps.filter(isLeaveOn)) {
      if (has(s, "retinoid") && (has(s, "aha") || has(s, "bha"))) {
        add({
          id: `combo-formula-${s.productId}`,
          severity: "caution",
          title: `${s.name} combines a retinoid and an acid`,
          reason:
            "Formulated together these are usually buffered, but introduce slowly (2–3 nights a week) and patch test.",
          when,
          productIds: [s.productId],
        });
      }
    }

    if (when === "am") {
      const photosensitive = steps.filter(
        (s) => isLeaveOn(s) && s.type !== "spf" && (has(s, "retinoid") || has(s, "aha")),
      );
      if (photosensitive.length) {
        add({
          id: "photosensitive-am",
          severity: "caution",
          title: "Sun-sensitising active in the morning",
          reason:
            "Retinoids and AHAs make skin more sensitive to UV. They’re better used at night.",
          when: "am",
          productIds: ids(photosensitive),
        });
      }
    }
  }

  // Report the alternation the builder applied, so the user knows why.
  const nightA = routine.pm.filter((s) => s.cadence === "alternate-a");
  const nightB = routine.pm.filter((s) => s.cadence === "alternate-b");
  if (nightA.length && nightB.length) {
    add({
      id: "alternating-nights",
      severity: "caution",
      title: "Retinoid and acid split onto alternate nights",
      reason:
        "Used on the same night they often cause redness and peeling, so your evening routine alternates: Night A for the retinoid, Night B for the acid.",
      when: "pm",
      productIds: ids([...nightA, ...nightB]),
    });
  }

  // No SPF in the morning.
  const hasSpf = routine.am.some((s) => s.type === "spf");
  if (!hasSpf && products.length) {
    const sensitising = products.filter((p) => has(p, "retinoid") || isExfoliant(p));
    add({
      id: "no-spf",
      severity: sensitising.length ? "conflict" : "caution",
      title: "No SPF in your morning routine",
      reason: sensitising.length
        ? "You’re using actives that make skin more sun-sensitive. Daily SPF 30+ is what keeps their results — and your skin — safe."
        : "Daily broad-spectrum SPF 30+ is the single most effective step against sun damage and early ageing.",
      when: "am",
      productIds: sensitising.map((p) => p.id),
    });
  }

  // Fragrance alongside strong actives.
  const strongActive = products.some((p) => has(p, "retinoid") || has(p, "aha") || has(p, "bha"));
  const fragranced = products.filter((p) => isLeaveOn(p) && (p.hasFragrance || p.hasEssentialOil));
  if (strongActive && fragranced.length) {
    add({
      id: "fragrance-actives",
      severity: "tip",
      title: "Fragrance + strong actives",
      reason:
        "Fragrance and essential oils are a common irritant. If your skin gets reactive, swap the fragranced leave-on first.",
      when: "both",
      productIds: fragranced.map((p) => p.id),
    });
  }

  // Niacinamide + vitamin C myth-buster.
  for (const when of ["am", "pm"] as const) {
    const steps = routine[when];
    if (steps.some((s) => has(s, "niacinamide")) && steps.some((s) => has(s, "vitamin-c"))) {
      add({
        id: "niacinamide-vitc",
        severity: "tip",
        title: "Niacinamide + vitamin C are fine together",
        reason: PAIR_RULES.niacinamideVitc.flagReason,
        when,
        productIds: ids(steps.filter((s) => has(s, "niacinamide") || has(s, "vitamin-c"))),
      });
    }
  }

  if (products.length && !products.some((p) => p.type === "cleanser")) {
    add({
      id: "no-cleanser",
      severity: "tip",
      title: "No cleanser on your shelf",
      reason: "A gentle cleanser in the evening removes sunscreen and grime so the rest of your routine can work.",
      when: "pm",
      productIds: [],
    });
  }
  if (products.length && !products.some((p) => p.type === "moisturizer")) {
    add({
      id: "no-moisturizer",
      severity: "tip",
      title: "No moisturizer",
      reason: "A moisturizer seals in hydration and buffers actives. Especially helpful if you use retinoids or acids.",
      when: "both",
      productIds: [],
    });
  }

  return [...flags.values()].sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
}
