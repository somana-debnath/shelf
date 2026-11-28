/**
 * Renders the 30 sample product labels in eval/products.ts into photo-like JPEGs
 * (public/samples/*.jpg) and writes ground truth to eval/labels.json.
 *
 * Difficulty tiers add realistic capture problems:
 *   clean     straight-on, high contrast, full resolution
 *   everyday  slight tilt, sensor noise, coloured label, uneven lighting, 900px wide
 *   tough     stronger tilt, heavy noise, blur, low contrast or dark label, 640px wide
 *
 * Run: npm run samples
 */
import { createCanvas, type SKRSContext2D } from "@napi-rs/canvas";
import fs from "node:fs";
import path from "node:path";
import { tagActives } from "../src/lib/actives";
import { lookupExact } from "../src/lib/ingredientDb";
import type { MatchedIngredient } from "../src/lib/types";
import { SAMPLE_PRODUCTS, type SampleProduct } from "../eval/products";

const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "public", "samples");
const LABELS = path.join(ROOT, "eval", "labels.json");

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FONTS = ["Arial", "Georgia", "Verdana", "Trebuchet MS", "Segoe UI", "Calibri", "Tahoma", "Cambria", "Century Gothic", "Gill Sans MT", "Palatino Linotype", "Times New Roman"];

interface Palette {
  backdrop: [string, string];
  label: string;
  ink: string;
  accent: string;
}
const CLEAN: Palette[] = [
  { backdrop: ["#efe7dc", "#d9cbb8"], label: "#ffffff", ink: "#1d1b19", accent: "#9a4f48" },
  { backdrop: ["#e6ece4", "#c9d4c5"], label: "#fbf8f2", ink: "#222222", accent: "#4f6148" },
];
const EVERYDAY: Palette[] = [
  { backdrop: ["#d8cfc4", "#a99a88"], label: "#f6e3dc", ink: "#3a2a26", accent: "#8a4a43" },
  { backdrop: ["#cfd8d0", "#93a394"], label: "#e4ecdf", ink: "#2c3a2a", accent: "#4f6148" },
  { backdrop: ["#e3dccf", "#b9ab95"], label: "#fff6e6", ink: "#43382c", accent: "#a0703c" },
];
const TOUGH: Palette[] = [
  { backdrop: ["#5b5149", "#2f2924"], label: "#d9d0c3", ink: "#6b625a", accent: "#7c5a50" }, // low contrast
  { backdrop: ["#c9c0b5", "#8d8174"], label: "#2b2a33", ink: "#e9e2d8", accent: "#d7a99f" }, // dark label
  { backdrop: ["#b8c0b5", "#78806f"], label: "#c9d6cf", ink: "#55635a", accent: "#3f5045" }, // sage, low contrast
];

function wrap(ctx: SKRSContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function roundRect(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function render(p: SampleProduct, index: number) {
  const rand = mulberry32(1000 + index * 7919);
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
  const tier = p.difficulty;
  const palette = tier === "clean" ? pick(CLEAN) : tier === "everyday" ? pick(EVERYDAY) : TOUGH[index % TOUGH.length];
  const font = FONTS[index % FONTS.length];
  const bodyFont = tier === "clean" ? "Arial" : font;

  const W = 1200;
  const H = 1600;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");

  // Backdrop: a soft gradient like a bathroom shelf or vanity.
  const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
  g.addColorStop(0, palette.backdrop[0]);
  g.addColorStop(1, palette.backdrop[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const tilt = tier === "clean" ? 0 : (rand() - 0.5) * (tier === "everyday" ? 3 : 6);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate((tilt * Math.PI) / 180);
  ctx.translate(-W / 2, -H / 2);

  const LX = 110;
  const LY = 110;
  const LW = W - 220;
  const LH = H - 220;
  ctx.shadowColor = "rgba(0,0,0,0.25)";
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 12;
  roundRect(ctx, LX, LY, LW, LH, 36);
  ctx.fillStyle = palette.label;
  ctx.fill();
  ctx.shadowColor = "transparent";

  const pad = 70;
  const textX = LX + pad;
  const maxW = LW - pad * 2;
  let y = LY + 100;

  ctx.fillStyle = palette.accent;
  ctx.font = `600 30px "${font}"`;
  ctx.fillText(p.brand.toUpperCase().split("").join(" "), textX, y);
  y += 90;

  ctx.fillStyle = palette.ink;
  ctx.font = `bold 62px "${font}"`;
  for (const line of wrap(ctx, p.name, maxW)) {
    ctx.fillText(line, textX, y);
    y += 72;
  }
  ctx.font = `34px "${font}"`;
  ctx.fillText(p.typeLine, textX, y + 6);
  y += 56;
  ctx.font = `26px "${font}"`;
  ctx.fillStyle = palette.accent;
  ctx.fillText(p.size, textX, y + 4);
  y += 40;

  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(textX, y);
  ctx.lineTo(textX + maxW, y);
  ctx.stroke();
  y += 60;

  // Ingredient paragraphs, auto-sized to fit the label.
  const paragraphs: { heading: string; body: string }[] = [];
  if (p.activeIngredients) {
    paragraphs.push({ heading: "Active Ingredients:", body: p.activeIngredients.join(", ") });
    paragraphs.push({ heading: "Inactive Ingredients:", body: p.ingredients.join(", ") + "." });
  } else {
    paragraphs.push({ heading: "Ingredients:", body: p.ingredients.join(", ") + "." });
  }
  const footer = "Directions: Apply to clean skin. Avoid contact with eyes. Made in Portugal.";
  const available = LY + LH - 150 - y;
  let size = 34;
  let laid: { heading: string; lines: string[] }[] = [];
  for (; size >= 20; size -= 1) {
    ctx.font = `${size}px "${bodyFont}"`;
    laid = paragraphs.map((para) => ({ heading: para.heading, lines: wrap(ctx, `${para.heading} ${para.body}`, maxW) }));
    const lines = laid.reduce((s, l) => s + l.lines.length, 0);
    if (lines * size * 1.42 + (laid.length - 1) * size <= available) break;
  }
  ctx.fillStyle = palette.ink;
  ctx.font = `${size}px "${bodyFont}"`;
  for (const para of laid) {
    for (const line of para.lines) {
      ctx.fillText(line, textX, y);
      y += size * 1.42;
    }
    y += size;
  }
  ctx.font = `22px "${bodyFont}"`;
  ctx.fillStyle = palette.accent;
  for (const line of wrap(ctx, footer, maxW)) {
    ctx.fillText(line, textX, LY + LH - 100);
    break;
  }
  ctx.restore();

  // Uneven lighting: a soft highlight/shadow sweep across the frame.
  if (tier !== "clean") {
    const light = ctx.createLinearGradient(0, 0, W, H);
    light.addColorStop(0, "rgba(255,255,255,0.10)");
    light.addColorStop(0.6, "rgba(0,0,0,0)");
    light.addColorStop(1, `rgba(0,0,0,${tier === "tough" ? 0.22 : 0.12})`);
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, W, H);
  }

  // Sensor noise + blur.
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  const sigma = tier === "clean" ? 0 : tier === "everyday" ? 10 : 18;
  if (sigma) {
    for (let i = 0; i < d.length; i += 4) {
      const u = Math.max(1e-9, rand());
      const v = rand();
      const n = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) * sigma;
      d[i] += n;
      d[i + 1] += n;
      d[i + 2] += n;
    }
  }
  if (tier === "tough") boxBlur(d, W, H);
  ctx.putImageData(img, 0, 0);

  // Lower resolution, like a quick phone snap that got compressed.
  const outW = tier === "clean" ? 1200 : tier === "everyday" ? 900 : 640;
  const outH = Math.round((H * outW) / W);
  const out = createCanvas(outW, outH);
  const octx = out.getContext("2d");
  octx.imageSmoothingEnabled = true;
  octx.drawImage(canvas, 0, 0, outW, outH);
  return out.toBuffer("image/jpeg", 86);
}

function boxBlur(d: Uint8ClampedArray, w: number, h: number) {
  const src = new Uint8ClampedArray(d);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      for (let c = 0; c < 3; c++) {
        let s = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) s += src[((y + dy) * w + (x + dx)) * 4 + c];
        d[(y * w + x) * 4 + c] = s / 9;
      }
    }
  }
}

/** Resolve a printed ingredient to its canonical database entry (exact lookup only). */
function canonical(printed: string) {
  const cleaned = printed.replace(/\d+(\.\d+)?%/, "").trim();
  const candidates = [cleaned, cleaned.replace(/\s*\(.*\)\s*/, "").trim(), cleaned.match(/\(([^)]*)\)/)?.[1] ?? ""];
  for (const c of candidates) {
    const hit = c && lookupExact(c);
    if (hit) return hit;
  }
  throw new Error(`Ground truth ingredient not in database: "${printed}"`);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const labels = SAMPLE_PRODUCTS.map((p, i) => {
  const entries = [...(p.activeIngredients ?? []), ...p.ingredients].map(canonical);
  const matched: MatchedIngredient[] = entries.map((e, position) => ({
    raw: e.name, id: e.id, name: e.name, role: e.role, tags: e.tags, score: 1, position,
  }));
  const file = `${p.id}.jpg`;
  fs.writeFileSync(path.join(OUT_DIR, file), render(p, i));
  process.stdout.write(`rendered ${file} (${p.difficulty})\n`);
  return {
    id: p.id,
    file: `public/samples/${file}`,
    name: p.name,
    brand: p.brand,
    difficulty: p.difficulty,
    type: p.type,
    ingredients: matched.map((m) => m.id),
    actives: tagActives(matched).actives,
  };
});
fs.writeFileSync(LABELS, JSON.stringify(labels, null, 2) + "\n");
console.log(`\nWrote ${labels.length} labels to eval/labels.json`);
