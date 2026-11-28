import { STAGES, type RunState } from "@/lib/stageState";

const MARK = {
  done: { glyph: "✓", className: "text-ok" },
  running: { glyph: "›", className: "animate-pulse text-accent-ink" },
  error: { glyph: "✕", className: "text-bad" },
  pending: { glyph: "·", className: "text-muted" },
} as const;

/** A text bar like [██████░░░░] for the OCR stage. */
function bar(progress: number, width = 12) {
  const filled = Math.round(Math.max(0, Math.min(1, progress)) * width);
  return `[${"█".repeat(filled)}${"░".repeat(width - filled)}]`;
}

/** Monospace instrument readout of the four pipeline stages. */
export function ReadoutLog({ run }: { run: RunState }) {
  return (
    <ol aria-label="Pipeline stages" className="space-y-1 font-mono text-[11px] leading-5">
      {STAGES.map((stage, i) => {
        const view = run.stages[stage.id];
        const mark = MARK[view.status];
        return (
          <li key={stage.id} className="grid grid-cols-[1ch_minmax(0,1fr)] gap-x-2">
            <span aria-hidden="true" className={mark.className}>
              {mark.glyph}
            </span>
            <span className={`uppercase tracking-wider ${view.status === "pending" ? "text-muted" : "text-ink"}`}>
              {String(i + 1).padStart(2, "0")} {stage.title}
              <span className="sr-only">: {view.status}</span>
            </span>
            <span className="col-start-2 min-w-0 truncate text-muted empty:hidden">
              {view.status === "running" && stage.id === "ocr" && (
                <>
                  <span
                    role="progressbar"
                    aria-label="Reading label"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(view.progress * 100)}
                    className="text-accent-ink"
                  >
                    {bar(view.progress)} {Math.round(view.progress * 100)}%
                  </span>{" "}
                  {view.message ?? "Starting"}
                </>
              )}
              {view.status === "running" && stage.id !== "ocr" && stage.blurb}
              {(view.status === "done" || view.status === "error") && view.summary && (
                <span className={view.status === "error" ? "text-bad" : undefined}>{view.summary}</span>
              )}
              {view.cached && <span className="ml-2 text-ok">[cached]</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
