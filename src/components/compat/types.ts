import type { PairResult } from "@/lib/compatibility";

/** A product as the results views show it: its id, shelf letter and name. */
export interface CompatEntry {
  id: string;
  letter: string;
  name: string;
}

export interface CompatViewProps {
  products: CompatEntry[];
  pairs: PairResult[];
}

/** Look up the rating for two product ids in either order. */
export function pairLookup(pairs: PairResult[]) {
  const map = new Map<string, PairResult>();
  for (const p of pairs) {
    map.set(`${p.a}|${p.b}`, p);
    map.set(`${p.b}|${p.a}`, p);
  }
  return (a: string, b: string) => map.get(`${a}|${b}`);
}

/** Causes oriented to (first, second) regardless of how the pair was stored. */
export function causesFor(pair: PairResult, firstId: string) {
  return pair.a === firstId ? pair.causes : { a: pair.causes.b, b: pair.causes.a };
}
