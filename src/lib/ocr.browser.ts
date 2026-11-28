"use client";

import type { Worker } from "tesseract.js";
import { enhancePixels, targetScale } from "./preprocess";
import type { OcrFn } from "./pipeline";

let workerPromise: Promise<Worker> | null = null;
let currentProgress: ((p: number, msg?: string) => void) | null = null;

const STATUS_LABELS: Record<string, string> = {
  "loading tesseract core": "Loading OCR engine",
  "initializing tesseract": "Starting OCR engine",
  "loading language traineddata": "Loading English model",
  "initializing api": "Warming up",
  "recognizing text": "Reading the label",
};

async function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import("tesseract.js");
      return createWorker("eng", 1, {
        logger: (m: { status: string; progress: number }) => {
          // Model download/initialisation counts as the first 30% of the bar.
          const recognizing = m.status === "recognizing text";
          const p = recognizing ? 0.3 + m.progress * 0.7 : Math.min(0.3, m.progress * 0.3);
          currentProgress?.(p, STATUS_LABELS[m.status] ?? m.status);
        },
      });
    })().catch((e) => {
      workerPromise = null;
      throw e;
    });
  }
  return workerPromise;
}

/** Grayscale, contrast-stretch, auto-invert and resize a photo onto a canvas for OCR. */
export async function preprocessImage(blob: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" } as ImageBitmapOptions);
  const scale = targetScale(bitmap.width, bitmap.height);
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas is not available in this browser");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  const img = ctx.getImageData(0, 0, w, h);
  enhancePixels(img.data, w, h);
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** Jobs run one at a time on a shared worker; the queue keeps progress routing correct. */
let queue: Promise<unknown> = Promise.resolve();

export const browserOcr: OcrFn = (image, onProgress) => {
  const job = queue.then(async () => {
    currentProgress = onProgress;
    try {
      onProgress(0.02, "Preparing image");
      const canvas = await preprocessImage(image);
      onProgress(0.05, "Image cleaned up");
      const worker = await getWorker();
      const { data } = await worker.recognize(canvas);
      onProgress(1, "Done");
      return { text: data.text, confidence: data.confidence };
    } finally {
      currentProgress = null;
    }
  });
  queue = job.catch(() => undefined);
  return job;
};
