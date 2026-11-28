import { buildRoutine, evaluateRules, type Routine, type RoutineProduct } from "@/lib/routine";

const P = (
  id: string,
  type: RoutineProduct["type"],
  actives: RoutineProduct["actives"] = [],
  extra: Partial<RoutineProduct> = {},
): RoutineProduct => ({ id, name: id, type, actives, ...extra });

const ids = (steps: { productId: string }[]) => steps.map((s) => s.productId);
const flagIds = (r: Routine) => r.flags.map((f) => f.id);

describe("buildRoutine ordering and placement", () => {
  const shelf = [
    P("spf", "spf"),
    P("cream", "moisturizer"),
    P("vitc", "serum", ["vitamin-c"]),
    P("cleanser", "cleanser"),
    P("retinol", "serum", ["retinoid"]),
    P("toner", "toner"),
    P("oil", "oil"),
  ];
  const r = buildRoutine(shelf);

  it("orders AM thinnest to thickest with SPF last", () => {
    expect(ids(r.am)).toEqual(["cleanser", "toner", "vitc", "cream", "spf"]);
  });

  it("puts retinoids and oils in the evening only", () => {
    expect(ids(r.pm)).toEqual(["cleanser", "toner", "retinol", "cream", "oil"]);
    expect(ids(r.am)).not.toContain("retinol");
  });

  it("keeps SPF out of the evening", () => {
    expect(ids(r.pm)).not.toContain("spf");
  });

  it("places vitamin C before other serums", () => {
    expect(ids(buildRoutine([P("hydra", "serum"), P("vitc", "serum", ["vitamin-c"])]).am)).toEqual(["vitc", "hydra"]);
  });
});

describe("conflict resolution and rules", () => {
  it("splits retinoid and AHA onto alternate nights and explains why", () => {
    const r = buildRoutine([P("retinol", "serum", ["retinoid"]), P("aha", "serum", ["aha"]), P("spf", "spf")]);
    expect(Object.fromEntries(r.pm.map((s) => [s.productId, s.cadence]))).toEqual({
      retinol: "alternate-a",
      aha: "alternate-b",
    });
    expect(flagIds(r)).toContain("alternating-nights");
    expect(flagIds(r)).not.toContain("retinoid-acid-pm");
  });

  it("flags retinoid + acid if they end up in the same routine", () => {
    const routine: Routine = {
      am: [],
      pm: [
        { productId: "r", name: "r", type: "serum", actives: ["retinoid"], cadence: "daily" },
        { productId: "a", name: "a", type: "toner", actives: ["bha"], cadence: "daily" },
      ],
      flags: [],
    };
    const f = evaluateRules(routine, [P("r", "serum", ["retinoid"]), P("a", "toner", ["bha"])]).find(
      (x) => x.id === "retinoid-acid-pm",
    );
    expect(f?.severity).toBe("conflict");
    expect(f?.reason).toMatch(/alternate nights/);
  });

  it("moves benzoyl peroxide to the morning when a retinoid is present", () => {
    const r = buildRoutine([P("bpo", "treatment", ["benzoyl-peroxide"]), P("retinol", "serum", ["retinoid"]), P("spf", "spf")]);
    expect(ids(r.am)).toContain("bpo");
    expect(ids(r.pm)).not.toContain("bpo");
    expect(flagIds(r)).not.toContain("retinoid-bpo-pm");
  });

  it("warns about vitamin C with benzoyl peroxide in the same morning", () => {
    const r = buildRoutine([
      P("bpo", "treatment", ["benzoyl-peroxide"]),
      P("retinol", "serum", ["retinoid"]),
      P("vitc", "serum", ["vitamin-c"]),
      P("spf", "spf"),
    ]);
    expect(r.flags.find((f) => f.id === "vitc-bpo-am")?.severity).toBe("caution");
  });

  it("flags a missing SPF, as a conflict when sun-sensitising actives are used", () => {
    expect(buildRoutine([P("cream", "moisturizer")]).flags.find((f) => f.id === "no-spf")?.severity).toBe("caution");
    expect(buildRoutine([P("retinol", "serum", ["retinoid"])]).flags.find((f) => f.id === "no-spf")?.severity).toBe(
      "conflict",
    );
  });

  it("does not flag SPF when one is present", () => {
    expect(flagIds(buildRoutine([P("spf", "spf")]))).not.toContain("no-spf");
  });

  it("flags several exfoliants in one routine", () => {
    expect(flagIds(buildRoutine([P("aha", "toner", ["aha"]), P("bha", "serum", ["bha"]), P("spf", "spf")]))).toContain(
      "multi-acid-pm",
    );
  });

  it("flags doubling up on retinoids", () => {
    const r = buildRoutine([P("r1", "serum", ["retinoid"]), P("r2", "moisturizer", ["retinoid"]), P("spf", "spf")]);
    expect(flagIds(r)).toContain("multi-retinoid-pm");
  });

  it("treats acid cleansers as wash-off (no retinoid conflict)", () => {
    const r = buildRoutine([P("bhawash", "cleanser", ["bha"]), P("retinol", "serum", ["retinoid"]), P("spf", "spf")]);
    expect(flagIds(r)).not.toContain("retinoid-acid-pm");
    expect(r.pm.every((s) => s.cadence === "daily")).toBe(true);
  });

  it("busts the niacinamide + vitamin C myth with a tip", () => {
    const r = buildRoutine([P("n", "serum", ["niacinamide"]), P("c", "serum", ["vitamin-c"]), P("spf", "spf")]);
    expect(r.flags.find((f) => f.id === "niacinamide-vitc")?.severity).toBe("tip");
  });

  it("orders flags by severity", () => {
    const order = ["conflict", "caution", "tip"];
    const sev = buildRoutine([P("retinol", "serum", ["retinoid"], { hasFragrance: true })]).flags.map((f) => f.severity);
    expect(sev).toEqual([...sev].sort((a, b) => order.indexOf(a) - order.indexOf(b)));
  });

  it("gives every flag a short plain-language reason", () => {
    const r = buildRoutine([
      P("retinol", "serum", ["retinoid"]),
      P("aha", "serum", ["aha"]),
      P("bpo", "treatment", ["benzoyl-peroxide"]),
    ]);
    for (const f of r.flags) {
      expect(f.reason.length).toBeGreaterThan(20);
      expect(f.reason.length).toBeLessThan(220);
    }
  });
});
