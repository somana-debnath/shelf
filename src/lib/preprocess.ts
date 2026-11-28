/**
 * Environment-agnostic image preprocessing for OCR. Works on raw RGBA pixel
 * buffers so the exact same code runs in the browser (canvas ImageData) and
 * in the Node evaluation harness (@napi-rs/canvas ImageData).
 */

export interface PreprocessOptions {
  /** Target length (px) for the longer side. Tesseract prefers ~300 DPI-ish text. */
  targetLongSide?: number;
  /** Clip this fraction of darkest/brightest pixels when stretching contrast. */
  clipPercent?: number;
  /** 3×3 mean filter before stretching, so sensor noise isn't amplified. */
  denoise?: boolean;
  /** Otsu threshold to pure black/white after stretching. */
  binarize?: boolean;
}

export interface PreprocessReport {
  scale: number;
  inverted: boolean;
  low: number;
  high: number;
}

/** Scale factor to bring the long side near the target (upscale small photos, shrink huge ones). */
export function targetScale(width: number, height: number, targetLongSide = 2200): number {
  const long = Math.max(width, height);
  if (long <= 0) return 1;
  if (long < targetLongSide * 0.8) return Math.min(3, targetLongSide / long);
  if (long > targetLongSide * 1.6) return (targetLongSide * 1.6) / long;
  return 1;
}

/**
 * In-place: convert to grayscale (Rec. 601 luma), invert if the label is light
 * text on a dark background, then stretch contrast between percentiles.
 */
export function enhancePixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  opts: PreprocessOptions = {},
): Omit<PreprocessReport, "scale"> {
  const clip = opts.clipPercent ?? 0.02;
  const n = width * height;
  const gray = new Uint8Array(n);
  const hist = new Uint32Array(256);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const y = (data[p] * 299 + data[p + 1] * 587 + data[p + 2] * 114) / 1000;
    const v = y | 0;
    gray[i] = v;
    hist[v]++;
  }

  if (opts.denoise) boxBlurGray(gray, width, height, hist);

  const percentile = (q: number) => {
    const target = n * q;
    let acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc > 0 && acc >= target) return v;
    }
    return 255;
  };

  // Text is the minority of pixels; if the dominant (median) tone is dark the label is inverted.
  const median = percentile(0.5);
  const inverted = median < 100;
  let low = percentile(clip);
  let high = percentile(1 - clip);
  if (high - low < 16) {
    low = Math.max(0, low - 8);
    high = Math.min(255, high + 8);
  }
  const range = Math.max(1, high - low);

  for (let i = 0; i < n; i++) {
    let v = ((gray[i] - low) * 255) / range;
    v = v < 0 ? 0 : v > 255 ? 255 : v;
    gray[i] = inverted ? 255 - v : v;
  }
  const threshold = opts.binarize ? otsu(gray) : -1;
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const v = threshold >= 0 ? (gray[i] > threshold ? 255 : 0) : gray[i];
    data[p] = data[p + 1] = data[p + 2] = v;
    data[p + 3] = 255;
  }
  return { inverted, low, high };
}

/** In-place 3×3 mean filter on a grayscale buffer; rebuilds the histogram. */
function boxBlurGray(gray: Uint8Array, w: number, h: number, hist: Uint32Array) {
  const src = gray.slice();
  hist.fill(0);
  for (let y = 0; y < h; y++) {
    const y0 = y > 0 ? y - 1 : y;
    const y1 = y < h - 1 ? y + 1 : y;
    for (let x = 0; x < w; x++) {
      const x0 = x > 0 ? x - 1 : x;
      const x1 = x < w - 1 ? x + 1 : x;
      let s = 0;
      let c = 0;
      for (let yy = y0; yy <= y1; yy++)
        for (let xx = x0; xx <= x1; xx++) {
          s += src[yy * w + xx];
          c++;
        }
      const v = (s / c) | 0;
      gray[y * w + x] = v;
      hist[v]++;
    }
  }
}

/** Otsu's method: the threshold that best separates ink from background. */
export function otsu(gray: Uint8Array): number {
  const hist = new Float64Array(256);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  const total = gray.length;
  let sumAll = 0;
  for (let v = 0; v < 256; v++) sumAll += v * hist[v];
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let threshold = 127;
  for (let v = 0; v < 256; v++) {
    wB += hist[v];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += v * hist[v];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) {
      best = between;
      threshold = v;
    }
  }
  return threshold;
}
