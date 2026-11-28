import { analyzeText } from "@/lib/analyze";
import {
  checkCompatibility,
  countRatings,
  NO_CONFLICT_REASON,
  PAIR_RULES,
  ratePair,
  sortWorstFirst,
  type CompatProduct,
} from "@/lib/compatibility";
import type { ActiveTag } from "@/lib/types";

const P = (id: string, actives: ActiveTag[], roles: string[] = []): CompatProduct => ({
  id,
  name: id,
  actives,
  ingredients: roles.map((role) => ({ role })),
});

describe("ratePair: avoid", () => {
  it.each([
    ["retinoid + AHA", ["retinoid"], ["aha"], PAIR_RULES.retinoidAcid],
    ["retinoid + BHA", ["retinoid"], ["bha"], PAIR_RULES.retinoidAcid],
    ["retinoid + benzoyl peroxide", ["retinoid"], ["benzoyl-peroxide"], PAIR_RULES.retinoidBpo],
    ["vitamin C + benzoyl peroxide", ["vitamin-c"], ["benzoyl-peroxide"], PAIR_RULES.vitcBpo],
    ["two retinoids", ["retinoid"], ["retinoid"], PAIR_RULES.multiRetinoid],
  ] as [string, ActiveTag[], ActiveTag[], (typeof PAIR_RULES)[keyof typeof PAIR_RULES]][])(
    "%s",
    (_, a, b, rule) => {
      const r = ratePair(P("a", a), P("b", b));
      expect(r).toMatchObject({ rating: "avoid", reason: rule.reason, ruleId: rule.id });
    },
  );

  it("is symmetric, with causes reported in argument order", () => {
    const ab = ratePair(P("a", ["aha"]), P("b", ["retinoid"]));
    const ba = ratePair(P("b", ["retinoid"]), P("a", ["aha"]));
    expect({ ...ab, causes: undefined }).toEqual({ ...ba, causes: undefined });
    expect(ab.causes).toEqual({ a: ["AHA"], b: ["Retinoid"] });
    expect(ba.causes).toEqual({ a: ["Retinoid"], b: ["AHA"] });
  });
});

describe("ratePair: use apart", () => {
  it("vitamin C + AHA/BHA (stacked low pH)", () => {
    expect(ratePair(P("c", ["vitamin-c"]), P("a", ["bha"]))).toMatchObject({ rating: "use-apart", ruleId: "vitc-acid" });
  });

  it("two different exfoliating acids, including PHA", () => {
    expect(ratePair(P("a", ["aha"]), P("b", ["bha"]))).toMatchObject({ rating: "use-apart", ruleId: "multi-acid" });
    expect(ratePair(P("a", ["pha"]), P("b", ["aha"]))).toMatchObject({ rating: "use-apart", ruleId: "multi-acid" });
  });

  it("PHA alone does not clash with a retinoid (gentle acid)", () => {
    expect(ratePair(P("r", ["retinoid"]), P("p", ["pha"])).rating).toBe("works-well");
  });
});

describe("ratePair: works well", () => {
  it("niacinamide supports a retinoid", () => {
    expect(ratePair(P("r", ["retinoid"]), P("n", ["niacinamide"]))).toMatchObject({
      rating: "works-well",
      reason: PAIR_RULES.retinoidSupport.reason,
      ruleId: "retinoid-support",
    });
  });

  it("ceramides (by ingredient role) support a retinoid", () => {
    expect(ratePair(P("r", ["retinoid"]), P("m", [], ["ceramide", "emollient"])).ruleId).toBe("retinoid-support");
  });

  it("niacinamide + vitamin C is fine", () => {
    expect(ratePair(P("n", ["niacinamide"]), P("c", ["vitamin-c"]))).toMatchObject({
      rating: "works-well",
      ruleId: "niacinamide-vitc",
    });
  });

  it("products with no actives get the no-conflict reason", () => {
    const none = { rating: "works-well", reason: NO_CONFLICT_REASON, ruleId: null, causes: { a: [], b: [] } };
    expect(ratePair(P("a", []), P("b", []))).toEqual(none);
    expect(ratePair(P("a", []), P("r", ["retinoid"]))).toEqual(none);
  });

  it("works without ingredient data", () => {
    expect(ratePair({ id: "a", name: "a", actives: [] }, { id: "r", name: "r", actives: ["retinoid"] }).rating).toBe(
      "works-well",
    );
  });
});

describe("worst rating wins", () => {
  it("avoid beats a supporting works-well rule, and the reason comes from the avoid rule", () => {
    // Niacinamide supports the retinoid, but the AHA in the same product clashes with it.
    const r = ratePair(P("r", ["retinoid"]), P("x", ["niacinamide", "aha"]));
    expect(r).toMatchObject({ rating: "avoid", reason: PAIR_RULES.retinoidAcid.reason, ruleId: "retinoid-acid" });
    // Causes come from the winning rule, not the niacinamide support rule.
    expect(r.causes).toEqual({ a: ["Retinoid"], b: ["AHA"] });
  });

  it("avoid beats use apart", () => {
    // Vitamin C vs a BHA + benzoyl peroxide gel: stacked low pH (use apart) and oxidised (avoid).
    const r = ratePair(P("c", ["vitamin-c"]), P("g", ["bha", "benzoyl-peroxide"]));
    expect(r).toMatchObject({ rating: "avoid", ruleId: "vitc-bpo", reason: PAIR_RULES.vitcBpo.reason });
  });

  it("use apart beats works well", () => {
    const r = ratePair(P("c", ["vitamin-c"]), P("x", ["niacinamide", "aha"]));
    expect(r).toMatchObject({ rating: "use-apart", ruleId: "vitc-acid" });
  });
});

describe("causes", () => {
  it("names the actual ingredients from activeSources and ingredient roles", () => {
    const retinol: CompatProduct = { id: "r", name: "r", actives: ["retinoid"], activeSources: { retinoid: ["Retinol"] } };
    const cream: CompatProduct = {
      id: "m",
      name: "m",
      actives: [],
      ingredients: [
        { name: "Ceramide NP", role: "ceramide" },
        { name: "Squalane", role: "emollient" },
      ],
    };
    expect(ratePair(cream, retinol).causes).toEqual({ a: ["Ceramide NP"], b: ["Retinol"] });
  });
});

describe("sortWorstFirst / countRatings", () => {
  const pairs = [
    { id: 1, rating: "works-well" },
    { id: 2, rating: "avoid" },
    { id: 3, rating: "use-apart" },
    { id: 4, rating: "avoid" },
  ] as const;

  it("orders avoid, then use apart, then works well, stable within a rating", () => {
    expect(sortWorstFirst([...pairs]).map((p) => p.id)).toEqual([2, 4, 3, 1]);
  });

  it("counts each rating", () => {
    expect(countRatings([...pairs])).toEqual({ avoid: 2, "use-apart": 1, "works-well": 1 });
  });
});

describe("checkCompatibility", () => {
  it("returns every unordered pair once, in input order", () => {
    const res = checkCompatibility([P("a", []), P("b", []), P("c", []), P("d", [])]);
    expect(res.map((r) => `${r.a}${r.b}`)).toEqual(["ab", "ac", "ad", "bc", "bd", "cd"]);
  });

  it("handles 0 and 1 products", () => {
    expect(checkCompatibility([])).toEqual([]);
    expect(checkCompatibility([P("a", ["retinoid"])])).toEqual([]);
  });

  it("rates the landing-page shelf from real ingredient lists (green, amber, red)", () => {
    const shelf = [
      ["serum", "Aqua, Ascorbic Acid, Niacinamide, Propanediol, Ferulic Acid, Tocopherol"],
      ["retinoid", "Aqua, Squalane, Glycerin, Retinol, Bisabolol, Ceramide NP"],
      ["aha", "Aqua, Glycolic Acid, Sodium Hydroxide, Glycerin, Panthenol"],
    ].map(([id, inci]) => analyzeText(`Ingredients: ${inci}`, { id, name: id }));
    const byPair = Object.fromEntries(checkCompatibility(shelf).map((r) => [`${r.a}×${r.b}`, r.rating]));
    expect(byPair).toEqual({
      "serum×retinoid": "works-well",
      "serum×aha": "use-apart",
      "retinoid×aha": "avoid",
    });
  });
});
