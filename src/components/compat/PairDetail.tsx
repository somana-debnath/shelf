import type { PairResult } from "@/lib/compatibility";
import { RatingBadge } from "./rating";
import { causesFor, type CompatEntry } from "./types";

/** Reason plus the ingredients in each product that triggered the rating. */
export function PairCauses({ pair, first, second }: { pair: PairResult; first: CompatEntry; second: CompatEntry }) {
  const causes = causesFor(pair, first.id);
  if (!causes.a.length && !causes.b.length) {
    return <p className="label mt-3 normal-case tracking-normal">No interacting ingredients found.</p>;
  }
  return (
    <dl className="mt-3 border-t border-line font-mono text-[11px] leading-snug">
      {(
        [
          [first, causes.a],
          [second, causes.b],
        ] as [CompatEntry, string[]][]
      ).map(([entry, list]) => (
        <div key={entry.id} className="grid grid-cols-[2rem_1fr] border-b border-line">
          <dt className="border-r border-line py-1.5 text-center font-bold">{entry.letter}</dt>
          <dd className="px-2 py-1.5 text-ink">{list.join(", ") || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PairHeading({ first, second }: { first: CompatEntry; second: CompatEntry }) {
  return (
    <p className="font-mono text-xs font-bold uppercase tracking-label">
      {first.letter} × {second.letter}
      <span className="sr-only">
        : {first.name} and {second.name}
      </span>
    </p>
  );
}

/** Detail panel for the matrix's selected cell. */
export function PairDetail({
  pair,
  first,
  second,
  onClose,
}: {
  pair: PairResult;
  first: CompatEntry;
  second: CompatEntry;
  onClose: () => void;
}) {
  return (
    <section aria-label={`${first.name} and ${second.name}`} className="border border-ink bg-surface">
      <header className="flex items-center justify-between gap-3 border-b border-ink px-4 py-2">
        <PairHeading first={first} second={second} />
        <button
          type="button"
          onClick={onClose}
          className="min-h-[36px] px-2 font-mono text-[11px] uppercase tracking-label text-muted hover:text-ink"
        >
          Close
        </button>
      </header>
      <div className="p-4">
        <p className="text-sm font-semibold leading-snug">
          {first.name} <span className="text-muted">×</span> {second.name}
        </p>
        <div className="mt-3">
          <RatingBadge rating={pair.rating} />
        </div>
        <p className="mt-3 leading-relaxed">{pair.reason}</p>
        <p className="label mt-4">Caused by</p>
        <PairCauses pair={pair} first={first} second={second} />
      </div>
    </section>
  );
}
