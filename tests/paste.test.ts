import { analyzeText } from "@/lib/analyze";
import { ensureIngredientHeader } from "@/lib/extract";

/** What the "Paste" tab does: add a header if missing, then analyse as manual input. */
const paste = (text: string) => analyzeText(ensureIngredientHeader(text), { id: "x", source: "manual" });

describe("pasted ingredient lists", () => {
  it.each([
    ["Toner. Aqua, Glycolic Acid, Sodium Hydroxide, Glycerin", "toner"],
    ["Moisturizer. Aqua, Glycerin, Ceramide NP, Cholesterol, Squalane", "moisturizer"],
    ["Moisturiser. Aqua, Glycerin, Squalane", "moisturizer"],
    ["Gentle Night Cream\nAqua, Glycerin, Retinol, Squalane", "moisturizer"],
    ["Daily Fluid SPF 50. Aqua, Homosalate, Octocrylene, Glycerin", "spf"],
  ])("detects the type from a leading label: %s", (text, type) => {
    const r = paste(text);
    expect(r.type).toBe(type);
    expect(r.typeConfidence).toBeGreaterThan(0.5);
  });

  it("keeps the leading word out of the ingredient list", () => {
    const r = paste("Toner. Aqua, Glycolic Acid, Glycerin");
    expect(r.ingredients.map((i) => i.name)).toEqual(expect.arrayContaining(["Water", "Glycolic Acid", "Glycerin"]));
    expect(r.unmatched).not.toContain("Toner");
    expect(r.actives).toContain("aha");
  });

  it("does not treat a leading ingredient as a product name", () => {
    expect(ensureIngredientHeader("Aqua\nGlycerin\nRetinol")).toBe("Ingredients: Aqua\nGlycerin\nRetinol");
    expect(paste("Aqua\nGlycerin\nRetinol").actives).toContain("retinoid");
  });

  it("leaves a plain comma list and an existing header alone", () => {
    expect(ensureIngredientHeader("Aqua, Glycerin, Retinol")).toBe("Ingredients: Aqua, Glycerin, Retinol");
    expect(ensureIngredientHeader("Night Serum\nIngredients: Aqua")).toBe("Night Serum\nIngredients: Aqua");
  });
});
