"use client";

import { useState } from "react";
import { PairDetail } from "./PairDetail";
import { RATING_UI } from "./rating";
import { pairLookup, type CompatViewProps } from "./types";

/** Desktop view: products on both axes, one cell per pair. Clicking a cell shows why. */
export function CompatibilityMatrix({ products, pairs }: CompatViewProps) {
  const [selected, setSelected] = useState<[string, string] | null>(null);
  const lookup = pairLookup(pairs);
  const byId = new Map(products.map((p) => [p.id, p]));

  const selPair = selected && lookup(selected[0], selected[1]);
  const selFirst = selected && byId.get(selected[0]);
  const selSecond = selected && byId.get(selected[1]);
  const isSelected = (a: string, b: string) =>
    !!selected && ((selected[0] === a && selected[1] === b) || (selected[0] === b && selected[1] === a));

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,auto)_minmax(18rem,1fr)] lg:items-start">
      <div className="overflow-x-auto">
        <table className="border-collapse">
          <caption className="sr-only">
            Compatibility matrix. Each cell rates a pair of products; select a cell for the reason.
          </caption>
          <thead>
            <tr>
              <td className="border-b border-r border-ink" />
              {products.map((p) => (
                <th
                  key={p.id}
                  scope="col"
                  title={p.name}
                  className="h-10 w-12 min-w-[3rem] border-b border-ink font-mono text-xs font-bold"
                >
                  <span aria-hidden="true">{p.letter}</span>
                  <span className="sr-only">{p.name}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {products.map((row) => (
              <tr key={row.id}>
                <th scope="row" className="border-r border-ink pr-3 text-left font-normal">
                  <span className="flex min-h-[3rem] items-center gap-2">
                    <span className="grid h-6 w-6 shrink-0 place-items-center bg-ink font-mono text-[11px] font-bold text-bg">
                      {row.letter}
                    </span>
                    <span className="max-w-[12rem] truncate text-sm" title={row.name}>
                      {row.name}
                    </span>
                  </span>
                </th>
                {products.map((col) => {
                  if (row.id === col.id) {
                    return (
                      <td key={col.id} className="h-12 w-12 border border-line bg-surface-2" aria-label="Same product">
                        <span aria-hidden="true" className="block text-center font-mono text-xs text-muted">
                          —
                        </span>
                      </td>
                    );
                  }
                  const pair = lookup(row.id, col.id);
                  if (!pair) return <td key={col.id} className="h-12 w-12 border border-line" />;
                  const ui = RATING_UI[pair.rating];
                  const on = isSelected(row.id, col.id);
                  return (
                    <td key={col.id} className="h-12 w-12 border border-line p-0">
                      <button
                        type="button"
                        onClick={() => setSelected(on ? null : [row.id, col.id])}
                        aria-pressed={on}
                        aria-label={`${row.name} × ${col.name}: ${ui.label}`}
                        className={`grid h-12 w-12 place-items-center font-mono text-base font-bold transition-[outline] ${ui.cell} ${
                          on ? "outline outline-2 -outline-offset-2 outline-ink" : "hover:outline hover:outline-1 hover:-outline-offset-2 hover:outline-ink"
                        }`}
                      >
                        <span aria-hidden="true">{ui.glyph}</span>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div aria-live="polite">
        {selPair && selFirst && selSecond ? (
          <PairDetail pair={selPair} first={selFirst} second={selSecond} onClose={() => setSelected(null)} />
        ) : (
          <p className="border border-dashed border-line p-4 font-mono text-xs leading-relaxed text-muted">
            Select a cell to see the reason and the ingredients behind it.
          </p>
        )}
      </div>
    </div>
  );
}
