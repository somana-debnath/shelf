import { countRatings } from "@/lib/compatibility";
import { CompatibilityMatrix } from "./CompatibilityMatrix";
import { PairList } from "./PairList";
import { RATING_UI, RATINGS_WORST_FIRST } from "./rating";
import type { CompatViewProps } from "./types";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "6 pairs checked · 1 avoid · 2 use apart · 3 works well" */
export function summaryLine(pairs: CompatViewProps["pairs"]) {
  const counts = countRatings(pairs);
  return [
    `${plural(pairs.length, "pair")} checked`,
    ...RATINGS_WORST_FIRST.map((r) => `${counts[r]} ${RATING_UI[r].label.toLowerCase()}`),
  ].join(" · ");
}

export function CompatibilityResults({
  products,
  pairs,
  pending = 0,
}: CompatViewProps & { /** Labels still being read. */ pending?: number }) {
  if (products.length < 2) {
    const only = products[0];
    return (
      <div className="border border-dashed border-ink p-6 text-center sm:p-10">
        <p className="label">0 pairs checked</p>
        <p className="mt-3 text-xl font-semibold">
          {only ? "Add one more product to compare" : "Add at least two products"}
        </p>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted">
          {only
            ? `Compatibility is checked in pairs. Add another product to see how it gets along with ${only.name}.`
            : "Compatibility is checked in pairs. Add products with a photo, a demo label or a typed ingredient list."}
        </p>
        {pending > 0 && <p className="label mt-4">Reading {plural(pending, "label")}…</p>}
      </div>
    );
  }

  return (
    <div>
      <p className="border-y border-ink py-2 font-mono text-xs uppercase tracking-wider" aria-live="polite">
        {summaryLine(pairs)}
        {pending > 0 && <span className="text-muted"> · reading {plural(pending, "more label")}…</span>}
      </p>
      <div className="mt-6 hidden md:block">
        <CompatibilityMatrix products={products} pairs={pairs} />
      </div>
      <div className="mt-4 md:hidden">
        <PairList products={products} pairs={pairs} />
      </div>
      <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 font-mono text-[11px] uppercase tracking-wider text-muted" aria-label="Legend">
        {RATINGS_WORST_FIRST.map((r) => (
          <li key={r} className="flex items-center gap-2">
            <span aria-hidden="true" className={`grid h-5 w-5 place-items-center text-xs font-bold ${RATING_UI[r].cell}`}>
              {RATING_UI[r].glyph}
            </span>
            {RATING_UI[r].label}
          </li>
        ))}
      </ul>
    </div>
  );
}
