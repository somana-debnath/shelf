// @vitest-environment node
import { createLocalCache, hashBlob } from "@/lib/cache";
import type { ProductAnalysis } from "@/lib/types";

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

const fake = (id: string) => ({ id, name: id }) as unknown as ProductAnalysis;

describe("cache", () => {
  it("hashes identical bytes identically and different bytes differently", async () => {
    const a = await hashBlob(new Blob(["same"]));
    const b = await hashBlob(new Blob(["same"]));
    const c = await hashBlob(new Blob(["other"]));
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it("stores and returns results", async () => {
    const cache = createLocalCache(memoryStorage());
    await cache.set("k", fake("x"));
    expect((await cache.get("k"))?.name).toBe("x");
    expect(await cache.get("missing")).toBeNull();
  });

  it("evicts the least recently used entries past the limit", async () => {
    const cache = createLocalCache(memoryStorage());
    for (let i = 0; i < 45; i++) await cache.set(`k${i}`, fake(`p${i}`));
    expect(await cache.get("k0")).toBeNull();
    expect(await cache.get("k44")).not.toBeNull();
  });

  it("is a no-op without storage", async () => {
    const cache = createLocalCache(null);
    await cache.set("k", fake("x"));
    expect(await cache.get("k")).toBeNull();
  });
});
