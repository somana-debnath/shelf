import { applyEvent, initialRunState, overallProgress } from "@/lib/stageState";

describe("stage state reducer", () => {
  it("tracks running, progress and done per stage", () => {
    let s = initialRunState();
    expect(overallProgress(s)).toBe(0);
    s = applyEvent(s, { kind: "stage-start", stage: "ocr" });
    s = applyEvent(s, { kind: "stage-progress", stage: "ocr", progress: 0.5, message: "Reading" });
    expect(s.stages.ocr).toMatchObject({ status: "running", progress: 0.5, message: "Reading" });
    expect(s.status).toBe("running");
    s = applyEvent(s, { kind: "stage-done", stage: "ocr", summary: "Read 40 words" });
    expect(s.stages.ocr.status).toBe("done");
    expect(overallProgress(s)).toBeCloseTo(0.25);
  });

  it("never moves progress backwards", () => {
    let s = applyEvent(initialRunState(), { kind: "stage-progress", stage: "ocr", progress: 0.6 });
    s = applyEvent(s, { kind: "stage-progress", stage: "ocr", progress: 0.3 });
    expect(s.stages.ocr.progress).toBe(0.6);
  });

  it("records errors", () => {
    const s = applyEvent(initialRunState(), { kind: "error", stage: "ocr", message: "nope" });
    expect(s.status).toBe("error");
    expect(s.stages.ocr.status).toBe("error");
  });
});
