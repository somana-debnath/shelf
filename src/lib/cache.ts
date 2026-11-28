import { DB_VERSION } from "./ingredientDb";
import { PIPELINE_VERSION, type PipelineCache } from "./pipeline";
import type { ProductAnalysis } from "./types";

const PREFIX = `shelf:${PIPELINE_VERSION}:${DB_VERSION}:`;
const INDEX_KEY = `${PREFIX}index`;
const MAX_ENTRIES = 40;

/** SHA-256 of the image bytes, hex encoded. Identical photos → identical key. */
export async function hashBlob(blob: Blob): Promise<string> {
  const buf =
    typeof blob.arrayBuffer === "function" ? await blob.arrayBuffer() : await new Response(blob).arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * Small LRU cache of pipeline results in localStorage, keyed by image hash.
 * Keys are namespaced by pipeline + database version so upgrades invalidate old results.
 */
export function createLocalCache(storage: StorageLike | null = safeLocalStorage()): PipelineCache {
  const readIndex = (): string[] => {
    try {
      return JSON.parse(storage?.getItem(INDEX_KEY) ?? "[]");
    } catch {
      return [];
    }
  };
  const writeIndex = (idx: string[]) => storage?.setItem(INDEX_KEY, JSON.stringify(idx));

  return {
    async get(key) {
      if (!storage) return null;
      try {
        const raw = storage.getItem(PREFIX + key);
        if (!raw) return null;
        writeIndex([key, ...readIndex().filter((k) => k !== key)]);
        return JSON.parse(raw) as ProductAnalysis;
      } catch {
        return null;
      }
    },
    async set(key, value) {
      if (!storage) return;
      try {
        storage.setItem(PREFIX + key, JSON.stringify(value));
        const idx = [key, ...readIndex().filter((k) => k !== key)];
        for (const old of idx.slice(MAX_ENTRIES)) storage.removeItem(PREFIX + old);
        writeIndex(idx.slice(0, MAX_ENTRIES));
      } catch {
        /* quota exceeded or private mode */
      }
    },
  };
}

function safeLocalStorage(): StorageLike | null {
  try {
    if (typeof window === "undefined") return null;
    const s = window.localStorage;
    const probe = "__shelf_probe__";
    s.setItem(probe, "1");
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}
