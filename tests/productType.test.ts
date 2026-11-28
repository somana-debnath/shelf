import { extractIngredients } from "@/lib/extract";
import { detectProductType } from "@/lib/productType";

const detect = (front: string, list = "") => {
  const ings = extractIngredients(`Ingredients: ${list}`).ingredients;
  return detectProductType(front, ings, `${front}\n${list}`).type;
};

describe("detectProductType", () => {
  it.each([
    ["Gentle Foaming Cleanser", "cleanser"],
    ["Hydrating Toner", "toner"],
    ["Vitamin C Serum", "serum"],
    ["Blemish Spot Treatment", "treatment"],
    ["Barrier Repair Cream", "moisturizer"],
    ["Rosehip Face Oil", "oil"],
    ["Daily Sunscreen SPF 50", "spf"],
  ])("reads %s as %s", (front, type) => {
    expect(detect(front)).toBe(type);
  });

  it("tolerates OCR typos in keywords", () => {
    expect(detect("Brightening Serurn")).toBe("serum");
    expect(detect("Moisturiser")).toBe("moisturizer");
  });

  it("does not confuse Even Tone with toner", () => {
    expect(detect("Even Tone Serum")).toBe("serum");
  });

  it("calls a cleansing oil a cleanser", () => {
    expect(detect("Silk Cleansing Oil", "Caprylic/Capric Triglyceride, Jojoba Oil, Polysorbate 80")).toBe("cleanser");
  });

  it("uses UV filters when the label front is unreadable", () => {
    expect(detect("", "Water, Zinc Oxide, Titanium Dioxide, Glycerin")).toBe("spf");
  });

  it("uses surfactants near the top as a cleanser signal", () => {
    expect(detect("", "Water, Sodium Laureth Sulfate, Cocamidopropyl Betaine")).toBe("cleanser");
  });

  it("treats an SPF moisturizer as SPF", () => {
    expect(detect("Day Moisturizer Broad Spectrum SPF 40", "Avobenzone, Homosalate, Water")).toBe("spf");
  });

  it("falls back with low confidence when there is no signal", () => {
    expect(detectProductType("", [], "").confidence).toBeLessThan(0.3);
  });
});
