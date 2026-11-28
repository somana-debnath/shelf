import type { PipelineEvent, ProductAnalysis, StageId } from "./types";

export const STAGES: { id: StageId; title: string; blurb: string }[] = [
  { id: "ocr", title: "Reading the label", blurb: "OCR on your photo, right in the browser" },
  { id: "type", title: "Identifying the product", blurb: "Cleanser, serum, moisturizer or SPF?" },
  { id: "ingredients", title: "Matching ingredients", blurb: "Fuzzy-matched against 300 known INCI names" },
  { id: "actives", title: "Tagging actives", blurb: "Retinoids, acids, vitamin C, niacinamide, BPO" },
];

export type StageStatus = "pending" | "running" | "done" | "error";

export interface StageView {
  status: StageStatus;
  progress: number;
  message?: string;
  summary?: string;
  cached?: boolean;
}

export interface RunState {
  stages: Record<StageId, StageView>;
  status: "queued" | "running" | "done" | "error";
  result: ProductAnalysis | null;
  error?: string;
}

export function initialRunState(): RunState {
  const stages = Object.fromEntries(
    STAGES.map((s) => [s.id, { status: "pending", progress: 0 } satisfies StageView]),
  ) as Record<StageId, StageView>;
  return { stages, status: "queued", result: null };
}

/** Pure reducer: fold one streamed pipeline event into the per-product view state. */
export function applyEvent(state: RunState, event: PipelineEvent): RunState {
  const stages = { ...state.stages };
  switch (event.kind) {
    case "stage-start":
      stages[event.stage] = { ...stages[event.stage], status: "running", progress: 0 };
      return { ...state, stages, status: "running" };
    case "stage-progress":
      stages[event.stage] = {
        ...stages[event.stage],
        status: "running",
        progress: Math.max(stages[event.stage].progress, Math.min(1, event.progress)),
        message: event.message ?? stages[event.stage].message,
      };
      return { ...state, stages };
    case "stage-done":
      stages[event.stage] = {
        status: "done",
        progress: 1,
        summary: event.summary,
        cached: event.cached,
      };
      return { ...state, stages };
    case "error":
      stages[event.stage] = { ...stages[event.stage], status: "error", summary: event.message };
      return { ...state, stages, status: "error", error: event.message };
    case "done":
      return { ...state, stages, status: "done", result: event.result };
  }
}

/** 0..1 overall progress across the four stages, used for the progress line. */
export function overallProgress(state: RunState): number {
  const total = STAGES.reduce((sum, s) => {
    const v = state.stages[s.id];
    return sum + (v.status === "done" ? 1 : v.status === "running" ? Math.max(0.08, v.progress) : 0);
  }, 0);
  return total / STAGES.length;
}
