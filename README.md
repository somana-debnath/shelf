<p align="center">
  <img src="docs/hero.gif" alt="Shelf: the landing page asks 'Do your products actually get along?', then six product labels are read on /build and a compatibility matrix marks each pair works well, use apart or avoid" width="720" />
</p>

<h1 align="center">Shelf</h1>
<p align="center"><strong>Do your products actually get along?</strong></p>
<p align="center">
  Photograph or paste the ingredient lists from your skincare. Shelf checks every pair and tells you which ones
  work well together, which to use apart, and which to never layer, each with a one-line reason.<br/>
  Free, no sign-up, and private by design: everything runs in your browser.
</p>

---

## The problem: do my products clash?

Most people own more skincare than they have a plan for, and the labels don't help. They're written in INCI
(“Hydroxypinacolone Retinoate”, “Ascorbic Acid”), and nothing on the bottle tells you what it shouldn't be
layered with. The mistakes are easy to make and unpleasant to discover:

- a **retinoid with an AHA or BHA** in the same routine: redness, peeling, a damaged barrier
- **benzoyl peroxide** with a **retinoid** or **vitamin C**: one breaks the other down
- **vitamin C** stacked on an **exfoliating acid**: two low-pH products that sting together
- two retinoids, or two exfoliants, doubling the irritation instead of the results

Shelf reads each label, works out what's in it, and rates every pair on your shelf.

> **General guidance, not dermatological advice.** Shelf reads labels automatically and can make mistakes.
> Patch test new products, and talk to a dermatologist or pharmacist about prescription treatments, pregnancy,
> or any skin condition.

## How it works

```
photo or pasted list ─▶ 1. Read ─▶ 2. Identify ─▶ 3. Match ─▶ 4. Tag ─▶ pair rating engine ─▶ matrix
                         (OCR)      (type)         (INCI)      (actives)   (worst rule wins)
```

### 1. On-device OCR

The photo never leaves the browser. It's cleaned up on a `<canvas>`: resized so the text is about 300 DPI,
converted to grayscale, contrast-stretched between the 2nd and 98th percentiles, and auto-inverted when the
label is light text on a dark background. **Tesseract.js** then runs in a Web Worker. Each stage is streamed to
the UI by an async generator (`stage-start`, `stage-progress`, `stage-done`), and the product card shows it as a
monospace readout log.
[`preprocess.ts`](src/lib/preprocess.ts), [`ocr.browser.ts`](src/lib/ocr.browser.ts), [`pipeline.ts`](src/lib/pipeline.ts)

### 2. Ingredient matching

The extractor finds the `Ingredients:` section, including Drug Facts “Active / Inactive” panels. It repairs
hyphenation broken across lines, strips OCR junk from line edges and splits the list. Each token is
**fuzzy-matched** against a bundled database of the **300 most common skincare ingredients** and their aliases.
The matcher is a weighted Levenshtein distance in which common OCR confusions (`0/o`, `1/l/i`, `5/s`, `rn/m`)
are cheap. When OCR drops the commas, a dynamic-programming segmenter recovers the names. Every ingredient
carries tags (`retinoid`, `aha`, `bha`, `pha`, `vitamin-c`, `niacinamide`, `benzoyl-peroxide`, `azelaic-acid`)
and a role (e.g. `ceramide`), which the rating engine uses. The product type (cleanser, toner, serum, treatment,
moisturizer, oil, SPF) comes from typo-tolerant keyword scoring on the front of the label, plus signals from the
formula such as UV filters or surfactants near the top of the list.
[`extract.ts`](src/lib/extract.ts), [`fuzzy.ts`](src/lib/fuzzy.ts), [`productType.ts`](src/lib/productType.ts), [`actives.ts`](src/lib/actives.ts), [`ingredients.json`](src/data/ingredients.json)

### 3. The pair rating engine

[`compatibility.ts`](src/lib/compatibility.ts) rates **every pair** of products on one question: *is it okay
to layer these in the same routine?* The rules are a declarative table. Each rule has two sides (active tags
and/or ingredient roles), a rating and a one-line reason. A rule fires when one product matches one side and
the other product matches the other side.

| Rating | Rules |
|---|---|
| ✕ **Avoid** | retinoid + AHA/BHA · retinoid + benzoyl peroxide · vitamin C + benzoyl peroxide · two retinoids |
| ⇄ **Use apart** | vitamin C + AHA/BHA (stacked low pH) · two different exfoliating acids |
| ✓ **Works well** | retinoid + niacinamide or ceramides (barrier support) · niacinamide + vitamin C · anything with no rule match |

**Worst rule wins.** One pair can match several rules. A retinoid against a niacinamide + AHA serum matches
both the barrier-support rule and the retinoid + acid rule. The worst rating wins, and the reason and the
**causing ingredients** come from that rule, so the UI can say *Avoid: Retinol × Glycolic Acid* instead of a
vague warning.

The results page shows a count summary (`15 pairs checked · 1 avoid · 1 use apart · 13 works well`). On desktop
it's a **compatibility matrix** with products on both axes, where each cell shows the rating colour plus its
symbol, and clicking a cell opens the reason and the ingredients behind it. On mobile it's a list sorted worst
first.

The same rule table also gives the longer flag text to the older AM/PM routine builder
([`routine.ts`](src/lib/routine.ts)), which still runs below the results. Its job is different: it *schedules*
around a clash (a retinoid and an acid on alternating nights), while the rating engine reports the clash itself.

**Manual fallback.** If OCR misses something, every product card has an edit button, and there's a *Paste* tab
for lists copied from a brand's website. A leading “Toner.” or “Night Cream” on a pasted list is kept as the
label front, so the product type is detected correctly. **Caching:** results are cached in `localStorage` by
the SHA-256 of the image bytes, so re-scanning the same photo is instant.

## Evaluation results

`npm run eval` runs the real pipeline (Node Tesseract plus the same preprocessing and matching code as the
browser) over **30 labelled product photos** in [`public/samples`](public/samples), with ground truth in
[`eval/labels.json`](eval/labels.json). It scores ingredient extraction with micro-averaged precision, recall
and F1, plus product-type and active-tag accuracy.

<!-- EVAL:START -->
| Configuration | Ingredient precision | Ingredient recall | Ingredient F1 | Perfect lists | Product type | Active tags | Avg time / image |
|---|---|---|---|---|---|---|---|
| perfect-text | 100.0% | 100.0% | **100.0%** | 30/30 | 100.0% | 100.0% | — |
| raw | 100.0% | 99.7% | **99.8%** | 29/30 | 100.0% | 100.0% | 0.8s |
| preprocessed | 100.0% | 100.0% | **100.0%** | 30/30 | 100.0% | 100.0% | 1.8s |

Ingredient F1 / recall by capture difficulty:

| Configuration | Clean | Everyday | Tough |
|---|---|---|---|
| perfect-text | 100.0% / 100.0% | 100.0% / 100.0% | 100.0% / 100.0% |
| raw | 100.0% / 100.0% | 99.6% / 99.3% | 100.0% / 100.0% |
| preprocessed | 100.0% / 100.0% | 100.0% / 100.0% | 100.0% / 100.0% |
<!-- EVAL:END -->

- **perfect-text** feeds in the label text exactly as printed. It isolates the parser and matcher from OCR.
- **raw** runs Tesseract on the photo as-is.
- **preprocessed** applies the resize, grayscale, contrast and invert pipeline the app uses.

Per-image results are in [`eval/RESULTS.md`](eval/RESULTS.md). Last run: 2026-11-28 (UTC).

**Honest caveats.**
- **The photos are generated.** [`scripts/generate-samples.ts`](scripts/generate-samples.ts) renders them as
  flat label cards in three tiers: *clean*; *everyday* (tilt, noise, coloured labels, 900 px); and *tough*
  (heavy noise, blur, low contrast, 640 px). They aren't photos of curved, glossy bottles with tiny print, so
  expect lower accuracy on real shelves. That gap is why the manual fallback exists.
- **The set is saturated.** Treat it as a regression test, not a measure of real-world accuracy. The first
  version of the extractor scored 96.9% F1 here, and fixing its misses is what drove the junk-stripping and
  segmentation work.
- **The eval doesn't score the rating engine.** The pair ratings are covered by unit tests (each rule,
  worst-wins, causes, products with no actives) rather than a labelled dataset.
- **CI checks it.** The eval runs in CI with a 90% F1 quality gate.

## Tech stack

- **Next.js 15** (App Router, statically rendered) + **TypeScript**, deployable to **Vercel** with zero config.
  The landing-page example result is computed by the real engine at build time.
- **Tailwind CSS** with design tokens for a light “lab report” theme and an ink-dark theme. Every
  text/background pair, including the three status colours, is checked for **WCAG AA** in the test suite
  ([`contrast.test.ts`](tests/contrast.test.ts)).
- **Space Grotesk** (headings) + **JetBrains Mono** (labels, ingredient lists, data), self-hosted as variable
  fonts via `next/font/local` (OFL, licences in [`src/app/fonts`](src/app/fonts)), so builds never fetch from
  Google Fonts.
- **Tesseract.js** for in-browser OCR; **html-to-image** for the routine PNG export; **Framer Motion** in the
  routine card.
- **Vitest** + Testing Library: 177 tests across the matcher, extraction, paste handling, type detection, pair
  rating engine, routine builder, streaming pipeline, cache, preprocessing, components (matrix, pair list, cards)
  and contrast.
- **GitHub Actions**: typecheck, lint, tests and build, plus the OCR eval with a quality gate.
- No backend, no API keys, no paid services.

## Running locally

Requires Node 20+.

```bash
npm install
npm run dev          # http://localhost:3007
npm test             # Vitest
npm run typecheck && npm run lint
npm run eval         # OCR evaluation over the 30 sample photos (writes eval/RESULTS.md)
npm run samples      # regenerate the sample label photos + ground truth
npm run gif          # re-record docs/hero.gif (needs `npm run build && npm start` running, plus Edge or Chrome)
```

To deploy, import the repo in Vercel; there are no environment variables. The first scan in a browser
downloads Tesseract's English model (~10 MB) from a CDN, and the browser caches it after that.

## Project layout

```
src/
  app/                   landing page (/) and the checker (/build)
  components/
    compat/              matrix, mobile pair list, results summary, rating styles
    builder/             add-product panel, spec-sheet product cards, OCR readout log, ingredient editor
    routine/             AM/PM routine card (PNG export)
  hooks/useShelf.ts      queue that streams each product through the pipeline, then rates all pairs
  lib/
    compatibility.ts     pair rating engine: rule table, worst-wins, causing ingredients
    pipeline.ts          async-generator pipeline: OCR → type → ingredients → actives
    preprocess.ts        grayscale / contrast / invert / resize (shared by browser + eval)
    extract.ts           ingredient section finder, cleaner, splitter, segmenter, paste header
    fuzzy.ts             OCR-aware weighted Levenshtein
    productType.ts       product type scoring
    routine.ts           AM/PM routine builder + flags
    cache.ts             SHA-256 image hash + localStorage LRU
  data/ingredients.json  300 ingredients with aliases, roles and tags
eval/                    harness, ablation, labels, results
scripts/                 sample label generator, hero GIF recorder
tests/                   Vitest suite
```
