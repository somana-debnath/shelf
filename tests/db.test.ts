import { INGREDIENTS, lookupExact, matchIngredient } from "@/lib/ingredientDb";

describe("ingredient database", () => {
  it("bundles exactly 300 ingredients with unique ids", () => {
    expect(INGREDIENTS).toHaveLength(300);
    expect(new Set(INGREDIENTS.map((i) => i.id)).size).toBe(300);
  });

  it("has no name/alias collisions between entries", () => {
    const seen = new Map<string, string>();
    for (const e of INGREDIENTS) {
      for (const n of [e.name, ...e.aliases]) {
        const k = n.toLowerCase();
        expect(seen.get(k) ?? e.id).toBe(e.id);
        seen.set(k, e.id);
      }
    }
  });

  it.each([
    ["retinoid", "Retinol"],
    ["aha", "Glycolic Acid"],
    ["bha", "Salicylic Acid"],
    ["vitamin-c", "Ascorbic Acid"],
    ["niacinamide", "Niacinamide"],
    ["benzoyl-peroxide", "Benzoyl Peroxide"],
  ])("tags %s actives (e.g. %s)", (tag, name) => {
    expect(lookupExact(name)?.tags).toContain(tag);
  });

  it("does not tag look-alike salicylates as BHA", () => {
    expect(lookupExact("Ethylhexyl Salicylate")?.tags).not.toContain("bha");
    expect(lookupExact("Benzyl Salicylate")?.tags).not.toContain("bha");
  });

  it("resolves INCI aliases", () => {
    expect(lookupExact("Aqua")?.name).toBe("Water");
    expect(lookupExact("Butyl Methoxydibenzoylmethane")?.name).toBe("Avobenzone");
    expect(lookupExact("Vitamin B3")?.name).toBe("Niacinamide");
  });

  it("fuzzy-matches typical OCR errors", () => {
    expect(matchIngredient("Glycer1n")?.entry.name).toBe("Glycerin");
    expect(matchIngredient("Niacinarnide")?.entry.name).toBe("Niacinamide");
    expect(matchIngredient("Phenoxyethanoi")?.entry.name).toBe("Phenoxyethanol");
    expect(matchIngredient("Sodium Hyaluronote")?.entry.name).toBe("Sodium Hyaluronate");
  });

  it("rejects unrelated words and very short noise", () => {
    expect(matchIngredient("Directions")).toBeNull();
    expect(matchIngredient("ab")).toBeNull();
    expect(matchIngredient("Portugal")).toBeNull();
  });
});
