import { cleanOcrLines, extractIngredients, findIngredientSection, splitIngredients } from "@/lib/extract";

const names = (text: string) => extractIngredients(text).ingredients.map((i) => i.name);

describe("findIngredientSection", () => {
  it("scopes to text after the header and stops at directions", () => {
    const s = findIngredientSection("Glow Serum\nIngredients: Water, Glycerin.\nDirections: apply daily.");
    expect(s.headerFound).toBe(true);
    expect(s.front).toContain("Glow Serum");
    expect(s.text).toContain("Glycerin");
    expect(s.text).not.toContain("apply daily");
  });

  it("tolerates a misread header", () => {
    expect(findIngredientSection("lngredlents: Water, Glycerin").headerFound).toBe(true);
  });

  it("collects active and inactive sections from Drug Facts panels", () => {
    const text =
      "Active Ingredients: Zinc Oxide 18%, Titanium Dioxide 4%\nWarnings: for external use only\nInactive Ingredients: Water, Glycerin.";
    expect(names(text)).toEqual(["Zinc Oxide", "Titanium Dioxide", "Water", "Glycerin"]);
  });
});

describe("extractIngredients", () => {
  it("matches aliases and parentheticals to canonical names", () => {
    expect(names("Ingredients: Aqua (Water), Parfum (Fragrance), Butyl Methoxydibenzoylmethane")).toEqual([
      "Water",
      "Parfum",
      "Avobenzone",
    ]);
  });

  it("strips concentrations and footnote marks", () => {
    expect(names("Ingredients: Niacinamide 10%, *Squalane, Zinc PCA 1%")).toEqual([
      "Niacinamide",
      "Squalane",
      "Zinc PCA",
    ]);
  });

  it("re-joins words hyphenated across lines but keeps PEG-100", () => {
    expect(names("Ingredients: Water, Glyc-\nerin, PEG-\n100 Stearate")).toEqual([
      "Water",
      "Glycerin",
      "PEG-100 Stearate",
    ]);
  });

  it("recovers ingredients when OCR dropped the commas", () => {
    expect(names("Ingredients: Water Glycerin Sodium Hyaluronate Phenoxyethanol")).toEqual([
      "Water",
      "Glycerin",
      "Sodium Hyaluronate",
      "Phenoxyethanol",
    ]);
  });

  it("survives OCR noise glued to line edges", () => {
    const text = "Ale Ingredients: Aqua, Niacinamide, Zinc Lo\nPCA, Xanthan Gum, ee\nSi Le Phenoxyethanol.";
    expect(names(text)).toEqual(["Water", "Niacinamide", "Zinc PCA", "Xanthan Gum", "Phenoxyethanol"]);
  });

  it("deduplicates and reports unmatched tokens", () => {
    const r = extractIngredients("Ingredients: Water, Aqua, Unobtainium Complex, Glycerin");
    expect(r.ingredients.map((i) => i.name)).toEqual(["Water", "Glycerin"]);
    expect(r.unmatched).toEqual(["Unobtainium Complex"]);
  });

  it("works on a pasted list with no header", () => {
    expect(names("Water, Retinol, Squalane")).toHaveLength(3);
  });

  it("assigns positions in list order", () => {
    const r = extractIngredients("Ingredients: Water, Retinol, Squalane");
    expect(r.ingredients.map((i) => i.position)).toEqual([0, 1, 2]);
  });
});

describe("helpers", () => {
  it("drops junk-only lines", () => {
    expect(cleanOcrLines("Water, Glycerin\nAT . 5\nRetinol")).toBe("Water, Glycerin\nRetinol");
  });

  it("splits on commas, semicolons and bullets", () => {
    expect(splitIngredients("Water; Glycerin • Retinol, Squalane")).toEqual([
      "Water",
      "Glycerin",
      "Retinol",
      "Squalane",
    ]);
  });
});
