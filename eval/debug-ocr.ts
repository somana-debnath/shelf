/** Debug helper: print OCR text for one sample, raw and preprocessed. Usage: tsx eval/debug-ocr.ts 11-niacinamide-zinc */
import { createCanvas, loadImage } from "@napi-rs/canvas";
import fs from "node:fs";
import path from "node:path";
import { createWorker } from "tesseract.js";
import { extractIngredients } from "../src/lib/extract";
import { enhancePixels, targetScale } from "../src/lib/preprocess";

async function main() {
  const worker = await createWorker("eng", 1, { cachePath: path.join(__dirname, ".cache") });
  for (const id of process.argv.slice(2)) {
    const file = path.join(__dirname, "..", "public", "samples", `${id}.jpg`);
    const img = await loadImage(file);
    const s = targetScale(img.width, img.height);
    const c = createCanvas(Math.round(img.width * s), Math.round(img.height * s));
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const d = ctx.getImageData(0, 0, c.width, c.height);
    enhancePixels(d.data, c.width, c.height);
    ctx.putImageData(d, 0, 0);
    for (const [mode, input] of [["raw", fs.readFileSync(file)], ["pre", c.toBuffer("image/png")]] as const) {
      const text = (await worker.recognize(input)).data.text;
      console.log(`\n===== ${id} [${mode}] =====\n${text}`);
      console.log("unmatched:", extractIngredients(text).unmatched);
    }
  }
  await worker.terminate();
}
main();
