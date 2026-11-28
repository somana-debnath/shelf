import type { Rating } from "@/lib/compatibility";

/** Visual language for a compatibility rating. Colour is always paired with a symbol and a word. */
export const RATING_UI: Record<
  Rating,
  { label: string; glyph: string; line: string; border: string; badge: string; cell: string }
> = {
  "works-well": {
    label: "Works well",
    glyph: "✓",
    line: "bg-ok",
    border: "border-ok",
    badge: "border-ok bg-ok-soft text-ok",
    cell: "bg-ok-soft text-ok",
  },
  "use-apart": {
    label: "Use apart",
    glyph: "⇄",
    line: "bg-warn",
    border: "border-warn",
    badge: "border-warn bg-warn-soft text-warn",
    cell: "bg-warn-soft text-warn",
  },
  avoid: {
    label: "Avoid",
    glyph: "✕",
    line: "bg-bad",
    border: "border-bad",
    badge: "border-bad bg-bad-soft text-bad",
    cell: "bg-bad-soft text-bad",
  },
};

/** Worst first: the order ratings are listed in counts and legends. */
export const RATINGS_WORST_FIRST: Rating[] = ["avoid", "use-apart", "works-well"];

export function RatingBadge({ rating }: { rating: Rating }) {
  const s = RATING_UI[rating];
  return (
    <span className={`chip ${s.badge}`}>
      <span aria-hidden="true">{s.glyph}</span>
      {s.label}
    </span>
  );
}

/** Spreadsheet-style column letters: A…Z, then AA, AB… */
export function letterFor(index: number): string {
  let n = index + 1;
  let s = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}
