import { enhancePixels, otsu, targetScale } from "@/lib/preprocess";

function image(pixels: number[]) {
  const d = new Uint8ClampedArray(pixels.length * 4);
  pixels.forEach((v, i) => {
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
    d[i * 4 + 3] = 255;
  });
  return d;
}
const gray = (d: Uint8ClampedArray) => Array.from({ length: d.length / 4 }, (_, i) => d[i * 4]);

describe("preprocess", () => {
  it("upscales small photos and shrinks huge ones", () => {
    expect(targetScale(600, 800)).toBeGreaterThan(2);
    expect(targetScale(1500, 2000)).toBe(1);
    expect(targetScale(6000, 8000)).toBeLessThan(1);
  });

  it("stretches low contrast to the full range", () => {
    const d = image([100, 100, 100, 100, 100, 100, 140, 140, 140, 140]);
    enhancePixels(d, 10, 1, { clipPercent: 0 });
    expect(Math.min(...gray(d))).toBe(0);
    expect(Math.max(...gray(d))).toBe(255);
  });

  it("inverts light-on-dark labels so text ends up dark", () => {
    const d = image([20, 20, 20, 20, 20, 20, 20, 230, 230, 20]);
    const r = enhancePixels(d, 10, 1, { clipPercent: 0 });
    expect(r.inverted).toBe(true);
    expect(gray(d)[0]).toBe(255);
    expect(gray(d)[7]).toBe(0);
  });

  it("converts colour to grayscale", () => {
    const d = new Uint8ClampedArray([255, 0, 0, 255, 255, 255, 255, 255]);
    enhancePixels(d, 2, 1, { clipPercent: 0 });
    expect(d[0]).toBe(d[1]);
    expect(d[1]).toBe(d[2]);
  });

  it("binarizes with Otsu when asked", () => {
    const d = image([30, 40, 50, 200, 210, 220, 215, 205, 35, 45]);
    enhancePixels(d, 10, 1, { binarize: true, clipPercent: 0 });
    expect(new Set(gray(d))).toEqual(new Set([0, 255]));
  });

  it("otsu splits a bimodal histogram", () => {
    const t = otsu(new Uint8Array([10, 12, 14, 200, 210, 220]));
    expect(t).toBeGreaterThanOrEqual(14);
    expect(t).toBeLessThan(200);
  });
});
