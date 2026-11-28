import { runPipeline, runToCompletion, type PipelineCache } from "@/lib/pipeline";
import type { PipelineEvent, ProductAnalysis } from "@/lib/types";

const LABEL = "LUMEN LAB\nGentle Retinoid Serum\nIngredients: Water, Squalane, Retinol, Glycerin, Phenoxyethanol.";

const fakeOcr = (text = LABEL) =>
  vi.fn(async (_img: Blob, onProgress: (p: number, m?: string) => void) => {
    onProgress(0.2, "Loading");
    await Promise.resolve();
    onProgress(0.7, "Reading the label");
    return { text, confidence: 91 };
  });

function memoryCache(): PipelineCache & { store: Map<string, ProductAnalysis> } {
  const store = new Map<string, ProductAnalysis>();
  return {
    store,
    get: async (k) => store.get(k) ?? null,
    set: async (k, v) => void store.set(k, v),
  };
}

const blob = () => new Blob(["fake-image-bytes"], { type: "image/jpeg" });

describe("runPipeline", () => {
  it("streams the four stages in order, with OCR progress in between", async () => {
    const { events, result } = await runToCompletion({ id: "a", image: blob() }, { ocr: fakeOcr() });
    const seq = events
      .filter((e) => e.kind !== "stage-progress")
      .map((e) => ("stage" in e ? `${e.kind}:${e.stage}` : e.kind));
    expect(seq).toEqual([
      "stage-start:ocr",
      "stage-done:ocr",
      "stage-start:type",
      "stage-done:type",
      "stage-start:ingredients",
      "stage-done:ingredients",
      "stage-start:actives",
      "stage-done:actives",
      "done",
    ]);
    const progress = events.filter(
      (e): e is Extract<PipelineEvent, { kind: "stage-progress" }> => e.kind === "stage-progress",
    );
    expect(progress.map((p) => p.progress)).toEqual([0.2, 0.7]);
    expect(result?.type).toBe("serum");
    expect(result?.actives).toEqual(["retinoid"]);
    expect(result?.ingredients).toHaveLength(5);
  });

  it("yields events as they happen, not all at the end", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const ocr = vi.fn(async (_b: Blob, onProgress: (p: number) => void) => {
      onProgress(0.5);
      await gate;
      return { text: LABEL, confidence: 90 };
    });
    const gen = runPipeline({ id: "a", image: blob() }, { ocr });
    expect((await gen.next()).value).toMatchObject({ kind: "stage-start", stage: "ocr" });
    expect((await gen.next()).value).toMatchObject({ kind: "stage-progress", progress: 0.5 });
    release();
    expect((await gen.next()).value).toMatchObject({ kind: "stage-done", stage: "ocr" });
  });

  it("skips OCR for manually entered text", async () => {
    const ocr = fakeOcr();
    const { result } = await runToCompletion(
      { id: "m", text: "Ingredients: Water, Salicylic Acid, Glycerin", name: "My toner" },
      { ocr },
    );
    expect(ocr).not.toHaveBeenCalled();
    expect(result?.source).toBe("manual");
    expect(result?.name).toBe("My toner");
    expect(result?.actives).toEqual(["bha"]);
  });

  it("caches by image hash and replays stages from cache", async () => {
    const cache = memoryCache();
    const ocr = fakeOcr();
    const deps = { ocr, cache, hash: async () => "hash-1" };
    await runToCompletion({ id: "a", image: blob() }, deps);
    const second = await runToCompletion({ id: "b", image: blob() }, deps);
    expect(ocr).toHaveBeenCalledTimes(1);
    expect(second.result?.source).toBe("cache");
    expect(second.result?.id).toBe("b");
    const done = second.events.filter((e) => e.kind === "stage-done");
    expect(done).toHaveLength(4);
    expect(done.every((e) => e.kind === "stage-done" && e.cached)).toBe(true);
  });

  it("does not cache empty results", async () => {
    const cache = memoryCache();
    await runToCompletion({ id: "a", image: blob() }, { ocr: fakeOcr("blurry nothing"), cache, hash: async () => "h" });
    expect(cache.store.size).toBe(0);
  });

  it("reports OCR failures as an error event and stops", async () => {
    const ocr = vi.fn(async () => {
      throw new Error("worker crashed");
    });
    const { events, result } = await runToCompletion({ id: "a", image: blob() }, { ocr });
    expect(result).toBeNull();
    expect(events.at(-1)).toEqual({ kind: "error", stage: "ocr", message: "worker crashed" });
  });

  it("survives a broken cache", async () => {
    const cache: PipelineCache = {
      get: async () => {
        throw new Error("quota");
      },
      set: async () => {
        throw new Error("quota");
      },
    };
    const { result } = await runToCompletion({ id: "a", image: blob() }, { ocr: fakeOcr(), cache, hash: async () => "h" });
    expect(result?.ingredients.length).toBeGreaterThan(0);
  });
});
