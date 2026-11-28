import { ACTIVE_LABELS } from "@/lib/actives";
import type { ActiveTag } from "@/lib/types";

/**
 * Neutral spec-sheet tag for an active ingredient. Deliberately not green/amber/red:
 * those colours mean compatibility ratings on this site.
 */
export function ActiveChip({ tag, title }: { tag: ActiveTag; title?: string }) {
  return (
    <span className="chip border-line bg-surface-2 text-ink" title={title}>
      {ACTIVE_LABELS[tag]}
    </span>
  );
}
