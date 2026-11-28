import { sortWorstFirst } from "@/lib/compatibility";
import { PairCauses, PairHeading } from "./PairDetail";
import { RATING_UI, RatingBadge } from "./rating";
import type { CompatViewProps } from "./types";

/** Mobile view: every pair as a row, worst first, each with its reason. */
export function PairList({ products, pairs }: CompatViewProps) {
  const byId = new Map(products.map((p) => [p.id, p]));
  const rows = sortWorstFirst(pairs).filter((p) => byId.has(p.a) && byId.has(p.b));

  return (
    <ol aria-label="Pairs, worst first" className="border-t border-ink">
      {rows.map((pair) => {
        const first = byId.get(pair.a)!;
        const second = byId.get(pair.b)!;
        return (
          <li key={`${pair.a}|${pair.b}`} className="relative border-b border-line py-4 pl-4">
            <span aria-hidden="true" className={`absolute bottom-4 left-0 top-4 w-1 ${RATING_UI[pair.rating].line}`} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <PairHeading first={first} second={second} />
              <RatingBadge rating={pair.rating} />
            </div>
            <p className="mt-1 text-sm font-semibold leading-snug">
              {first.name} <span className="text-muted">×</span> {second.name}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-muted">{pair.reason}</p>
            <PairCauses pair={pair} first={first} second={second} />
          </li>
        );
      })}
    </ol>
  );
}
