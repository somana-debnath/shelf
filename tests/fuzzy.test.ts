import { compact, normalize, similarity, weightedDistance } from "@/lib/fuzzy";

describe("fuzzy", () => {
  it("normalizes accents, case and punctuation", () => {
    expect(normalize("  Ingrédients: AQUA/Water ")).toBe("ingredients aqua water");
  });

  it("treats OCR confusions as cheap substitutions", () => {
    expect(weightedDistance("glycerin", "glycer1n")).toBeCloseTo(0.35);
    expect(weightedDistance("glycerin", "glycexin")).toBe(1);
  });

  it("collapses rn into m", () => {
    expect(compact("Niacinarnide")).toBe(compact("Niacinamide"));
  });

  it("scores identical strings as 1 and unrelated as low", () => {
    expect(similarity("Retinol", "retinol")).toBe(1);
    expect(similarity("Retinol", "Squalane")).toBeLessThan(0.5);
  });
});
