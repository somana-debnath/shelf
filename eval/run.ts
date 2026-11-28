/**
 * Offline evaluation harness.
 *
 * For each of the 30 labelled sample photos it runs the real pipeline —
 * Tesseract OCR → product type → ingredient extraction → active tagging — and
 * scores ingredient extraction against ground truth (precision / recall / F1,
 * micro-averaged), plus product-type and active-tag accuracy.
 *
 * Three configurations are reported:
 *   perfect-text  the label text typed out exactly (isolates the matcher from OCR)
 *   raw           OCR on the photo as-is
 *   preprocessed  OCR after grayscale + contrast stretch + auto-invert + resize (what the app does)
 *
 * Run: npm run eval            (all three)
 *      npm run eval -- --mode=preprocessed --limit=5
 *      npm run eval -- --min-f1=0.9   (exit 1 if any configuration falls below)
 */
import { createCanvas, loadImage } from "@napi-rs/canvas";
import fs from "node:fs";
import path from "node:path";
import { createWorker } from "tesseract.js";
import { analyzeText } from "../src/lib/analyze";
import { enhancePixels, targetScale } from "../src/lib/preprocess";
import type { ActiveTag, ProductType } from "../src/lib/types";
import { SAMPLE_PRODUCTS } from "./products";

const ROOT = path.resolve(__dirname, "..");
const CACHE = path.join(__dirname, ".cache");

interface Label {
  id: string;
  file: string;
  name: string;
  brand: string;
  difficulty: string;
  type: ProductType;
  ingredients: string[];
  actives: ActiveTag[];
}

type Mode = "perfect-text" | "raw" | "preprocessed";

interface ItemResult {
  id: string;
  difficulty: string;
  tp: number;
  fp: number;
  fn: number;
  precision: number;
  recall: number;
  f1: number;
  typeCorrect: boolean;
  predictedType: ProductType;
  activesCorrect: boolean;
  missed: string[];
  extra: string[];
  ms: number;
}

interface Summary {
  mode: Mode;
  images: number;
  precision: number;
  recall: number;
  f1: number;
  perfectLists: number;
  typeAccuracy: number;
  activesAccuracy: number;
  avgMs: number;
  byDifficulty: Record<string, { images: number; f1: number; recall: number }>;
}

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v ?? "true"];
  }),
);
const modes: Mode[] =
  args.mode && args.mode !== "all" ? [args.mode as Mode] : ["perfect-text", "raw", "preprocessed"];
const limit = args.limit ? Number(args.limit) : Infinity;

const labels: Label[] = JSON.parse(fs.readFileSync(path.join(__dirname, "labels.json"), "utf8")).slice(0, limit);

function perfectText(id: string): string {
  const p = SAMPLE_PRODUCTS.find((s) => s.id === id)!;
  const lines = [p.brand.toUpperCase(), p.name, p.typeLine, p.size];
  if (p.activeIngredients) {
    lines.push(`Active Ingredients: ${p.activeIngredients.join(", ")}`);
    lines.push(`Inactive Ingredients: ${p.ingredients.join(", ")}.`);
  } else lines.push(`Ingredients: ${p.ingredients.join(", ")}.`);
  lines.push("Directions: Apply to clean skin. Avoid contact with eyes. Made in Portugal.");
  return lines.join("\n");
}

async function preprocess(file: string): Promise<Buffer> {
  const img = await loadImage(file);
  const scale = targetScale(img.width, img.height);
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  enhancePixels(data.data, w, h);
  ctx.putImageData(data, 0, 0);
  return canvas.toBuffer("image/png");
}

function score(label: Label, text: string, ms: number): ItemResult {
  const a = analyzeText(text, { id: label.id });
  const predicted = new Set(a.ingredients.map((i) => i.id));
  const truth = new Set(label.ingredients);
  const tp = [...predicted].filter((x) => truth.has(x)).length;
  const fp = predicted.size - tp;
  const fn = truth.size - tp;
  const precision = predicted.size ? tp / predicted.size : 0;
  const recall = truth.size ? tp / truth.size : 0;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  const sameActives =
    a.actives.length === label.actives.length && a.actives.every((x) => label.actives.includes(x));
  return {
    id: label.id,
    difficulty: label.difficulty,
    tp,
    fp,
    fn,
    precision,
    recall,
    f1,
    typeCorrect: a.type === label.type,
    predictedType: a.type,
    activesCorrect: sameActives,
    missed: label.ingredients.filter((x) => !predicted.has(x)),
    extra: [...predicted].filter((x) => !truth.has(x)),
    ms,
  };
}

function summarize(mode: Mode, items: ItemResult[]): Summary {
  const sum = (f: (i: ItemResult) => number) => items.reduce((s, i) => s + f(i), 0);
  const tp = sum((i) => i.tp);
  const fp = sum((i) => i.fp);
  const fn = sum((i) => i.fn);
  const precision = tp / Math.max(1, tp + fp);
  const recall = tp / Math.max(1, tp + fn);
  const byDifficulty: Summary["byDifficulty"] = {};
  for (const d of ["clean", "everyday", "tough"]) {
    const group = items.filter((i) => i.difficulty === d);
    if (!group.length) continue;
    const gtp = group.reduce((s, i) => s + i.tp, 0);
    const gp = gtp / Math.max(1, gtp + group.reduce((s, i) => s + i.fp, 0));
    const gr = gtp / Math.max(1, gtp + group.reduce((s, i) => s + i.fn, 0));
    byDifficulty[d] = { images: group.length, f1: gp + gr ? (2 * gp * gr) / (gp + gr) : 0, recall: gr };
  }
  return {
    mode,
    images: items.length,
    precision,
    recall,
    f1: precision + recall ? (2 * precision * recall) / (precision + recall) : 0,
    perfectLists: items.filter((i) => i.fp === 0 && i.fn === 0).length,
    typeAccuracy: items.filter((i) => i.typeCorrect).length / items.length,
    activesAccuracy: items.filter((i) => i.activesCorrect).length / items.length,
    avgMs: sum((i) => i.ms) / items.length,
    byDifficulty,
  };
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

async function main() {
  fs.mkdirSync(CACHE, { recursive: true });
  const needsOcr = modes.some((m) => m !== "perfect-text");
  const worker = needsOcr ? await createWorker("eng", 1, { cachePath: CACHE }) : null;

  const results: Record<string, { summary: Summary; items: ItemResult[] }> = {};
  for (const mode of modes) {
    const items: ItemResult[] = [];
    for (const label of labels) {
      const t0 = performance.now();
      let text: string;
      if (mode === "perfect-text") text = perfectText(label.id);
      else {
        const file = path.join(ROOT, label.file);
        const input = mode === "raw" ? fs.readFileSync(file) : await preprocess(file);
        text = (await worker!.recognize(input)).data.text;
      }
      const item = score(label, text, performance.now() - t0);
      items.push(item);
      process.stdout.write(
        `[${mode.padEnd(12)}] ${label.id.padEnd(34)} F1 ${pct(item.f1).padStart(6)}  type ${item.typeCorrect ? "✓" : `✗ (${item.predictedType})`}  actives ${item.activesCorrect ? "✓" : "✗"}\n`,
      );
    }
    results[mode] = { summary: summarize(mode, items), items };
  }
  await worker?.terminate();

  const out = {
    generatedAt: new Date().toISOString(),
    images: labels.length,
    summaries: Object.values(results).map((r) => r.summary),
    items: Object.fromEntries(Object.entries(results).map(([k, v]) => [k, v.items])),
  };
  fs.writeFileSync(path.join(__dirname, "results.json"), JSON.stringify(out, null, 2) + "\n");
  fs.writeFileSync(path.join(__dirname, "RESULTS.md"), renderMarkdown(out.summaries, results));

  console.log("\n" + renderTable(out.summaries));
  console.log("Wrote eval/results.json and eval/RESULTS.md");

  // Optional quality gate for CI: npm run eval -- --min-f1=0.9
  if (args["min-f1"]) {
    const floor = Number(args["min-f1"]);
    const failing = out.summaries.filter((s) => s.f1 < floor);
    if (failing.length) {
      console.error(`Ingredient F1 below ${floor}: ${failing.map((s) => `${s.mode}=${s.f1.toFixed(3)}`).join(", ")}`);
      process.exit(1);
    }
    console.log(`Quality gate passed (F1 >= ${floor}).`);
  }
}

function renderTable(summaries: Summary[]): string {
  const rows = [
    "| Configuration | Ingredient precision | Ingredient recall | Ingredient F1 | Perfect lists | Product type | Active tags | Avg time / image |",
    "|---|---|---|---|---|---|---|---|",
    ...summaries.map(
      (s) =>
        `| ${s.mode} | ${pct(s.precision)} | ${pct(s.recall)} | **${pct(s.f1)}** | ${s.perfectLists}/${s.images} | ${pct(s.typeAccuracy)} | ${pct(s.activesAccuracy)} | ${s.mode === "perfect-text" ? "—" : `${(s.avgMs / 1000).toFixed(1)}s`} |`,
    ),
  ];
  return rows.join("\n") + "\n";
}

function renderMarkdown(summaries: Summary[], results: Record<string, { items: ItemResult[] }>): string {
  const lines = [
    "# Evaluation results",
    "",
    `Generated by \`npm run eval\` on ${new Date().toISOString().slice(0, 10)} over ${labels.length} labelled sample photos (\`public/samples\`, ground truth in \`eval/labels.json\`).`,
    "",
    renderTable(summaries),
    "## By capture difficulty (ingredient F1 / recall)",
    "",
    "| Configuration | Clean | Everyday | Tough |",
    "|---|---|---|---|",
    ...summaries.map((s) => {
      const cell = (d: string) =>
        s.byDifficulty[d] ? `${pct(s.byDifficulty[d].f1)} / ${pct(s.byDifficulty[d].recall)}` : "—";
      return `| ${s.mode} | ${cell("clean")} | ${cell("everyday")} | ${cell("tough")} |`;
    }),
    "",
  ];
  const pre = results["preprocessed"]?.items;
  if (pre) {
    lines.push("## Per image (preprocessed OCR)", "", "| Image | Difficulty | F1 | Type | Missed | Extra |", "|---|---|---|---|---|---|");
    for (const i of pre) {
      lines.push(
        `| ${i.id} | ${i.difficulty} | ${pct(i.f1)} | ${i.typeCorrect ? "✓" : `✗ ${i.predictedType}`} | ${i.missed.join(", ") || "—"} | ${i.extra.join(", ") || "—"} |`,
      );
    }
    lines.push("");
  }
  return lines.join("\n");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
