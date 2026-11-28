/**
 * Records docs/hero.gif for the README by driving the real app.
 * Start the app first (npm run build && npm start), then: npm run gif
 * Uses the installed Microsoft Edge or Chrome via playwright-core (BROWSER_CHANNEL=chrome to switch).
 */
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { applyPalette, GIFEncoder, quantize } from "gifenc";
import fs from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:3007";
const OUT = path.resolve(__dirname, "..", "docs", "hero.gif");
const VIEW = { width: 1200, height: 760 };
const GIF_W = 720;

type Frame = { png: Buffer; delay: number };
const frames: Frame[] = [];
/** Capture a frame; if nothing changed since the last one, just extend its delay. */
const snap = async (page: Page, delay: number) => {
  const png = await page.screenshot();
  const last = frames[frames.length - 1];
  if (last && last.png.equals(png)) last.delay += delay;
  else frames.push({ png, delay });
};

async function main() {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? "msedge" });
  const page = await browser.newPage({ viewport: VIEW, colorScheme: "light" });

  // Smooth scroll so the GIF reads as one continuous take.
  const scrollTo = async (target: number, steps = 14) => {
    const from = await page.evaluate(() => window.scrollY);
    for (let i = 1; i <= steps; i++) {
      const eased = 1 - Math.pow(1 - i / steps, 3);
      await page.evaluate((y) => window.scrollTo(0, y), from + (target - from) * eased);
      await page.waitForTimeout(40);
      await snap(page, 60);
    }
  };
  const topOf = (selector: string, offset = 80) =>
    page.locator(selector).first().evaluate((el, o) => el.getBoundingClientRect().top + window.scrollY - o, offset);

  // 1. Landing hero, then the static example result.
  await page.goto(BASE, { waitUntil: "networkidle" });
  await snap(page, 2200);
  await scrollTo(await topOf("figure", 90));
  await snap(page, 2800);

  // 2. /build with the demo shelf: cards and the readout log streaming in.
  await page.goto(`${BASE}/build?demo=1`, { waitUntil: "networkidle" });
  await page.evaluate(() => window.scrollTo(0, 300));
  const start = Date.now();
  while (Date.now() - start < 240_000) {
    // OCR on six labels takes minutes; sample sparsely and play it back fast.
    await snap(page, 220);
    const done = await page.evaluate(
      () => /\d+ pairs checked/.test(document.body.innerText) && !/reading \d+ more label/i.test(document.body.innerText),
    );
    if (done) break;
    await page.waitForTimeout(4000);
  }

  // 3. Scroll to the compatibility matrix and open the worst pair.
  await scrollTo(await topOf("#results-heading", 24));
  await snap(page, 1400);
  const avoid = page.getByRole("button", { name: /: Avoid$/ }).first();
  if (await avoid.count()) {
    await avoid.hover();
    await snap(page, 500);
    await avoid.click();
    await page.waitForTimeout(300);
  }
  await snap(page, 4000);
  await browser.close();

  // Optional: dump frames for inspection (FRAMES_DIR=some/dir npm run gif).
  if (process.env.FRAMES_DIR) {
    fs.mkdirSync(process.env.FRAMES_DIR, { recursive: true });
    frames.forEach((f, i) => fs.writeFileSync(path.join(process.env.FRAMES_DIR!, `${String(i).padStart(3, "0")}.png`), f.png));
  }

  // Encode.
  const gif = GIFEncoder();
  const h = Math.round((VIEW.height * GIF_W) / VIEW.width);
  const canvas = createCanvas(GIF_W, h);
  const ctx = canvas.getContext("2d");
  for (const f of frames) {
    ctx.drawImage(await loadImage(f.png), 0, 0, GIF_W, h);
    const { data } = ctx.getImageData(0, 0, GIF_W, h);
    const palette = quantize(data, 256);
    gif.writeFrame(applyPalette(data, palette), GIF_W, h, { palette, delay: f.delay });
  }
  gif.finish();
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, gif.bytes());
  console.log(`Wrote ${OUT} (${frames.length} frames, ${(fs.statSync(OUT).size / 1e6).toFixed(1)} MB)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
