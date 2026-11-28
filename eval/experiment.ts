/**
 * Preprocessing ablation: OCR every sample under several preprocessing
 * variants and compare ingredient F1. Used to choose the app's defaults.
 * Run: npx tsx eval/experiment.ts
 */
import { createCanvas, loadImage } from "@napi-rs/canvas";
import fs from "node:fs";
import path from "node:path";
import { createWorker } from "tesseract.js";
import { analyzeText } from "../src/lib/analyze";
import { enhancePixels, targetScale, type PreprocessOptions } from "../src/lib/preprocess";

const labels = JSON.parse(fs.readFileSync(path.join(__dirname, "labels.json"), "utf8")) as { id: string; file: string; ingredients: string[] }[];

interface Variant { name: string; scale: number | null; opts?: PreprocessOptions; raw?: boolean }
const VARIANTS: Variant[] = [
  { name: "raw", scale: null, raw: true },
  { name: "scale2200+stretch", scale: 2200 },
  { name: "scale2200+denoise+stretch", scale: 2200, opts: { denoise: true } },
  { name: "scale1600+denoise+stretch", scale: 1600, opts: { denoise: true } },
  { name: "scale2200+denoise+stretch+otsu", scale: 2200, opts: { denoise: true, binarize: true } },
];

async function main() {
  const worker = await createWorker("eng", 1, { cachePath: path.join(__dirname, ".cache") });
  for (const v of VARIANTS) {
    let tp = 0, fp = 0, fn = 0;
    for (const l of labels) {
      const file = path.join(__dirname, "..", l.file);
      let input: Buffer;
      if (v.raw) input = fs.readFileSync(file);
      else {
        const img = await loadImage(file);
        const s = targetScale(img.width, img.height, v.scale!);
        const c = createCanvas(Math.round(img.width * s), Math.round(img.height * s));
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const d = ctx.getImageData(0, 0, c.width, c.height);
        enhancePixels(d.data, c.width, c.height, v.opts);
        ctx.putImageData(d, 0, 0);
        input = c.toBuffer("image/png");
      }
      const text = (await worker.recognize(input)).data.text;
      const pred = new Set(analyzeText(text, { id: l.id }).ingredients.map((i) => i.id));
      const truth = new Set(l.ingredients);
      const t = [...pred].filter((x) => truth.has(x)).length;
      tp += t; fp += pred.size - t; fn += truth.size - t;
    }
    const p = tp / (tp + fp), r = tp / (tp + fn);
    console.log(`${v.name.padEnd(34)} P ${(p * 100).toFixed(1)}  R ${(r * 100).toFixed(1)}  F1 ${((2 * p * r) / (p + r) * 100).toFixed(1)}`);
  }
  await worker.terminate();
}
main();
