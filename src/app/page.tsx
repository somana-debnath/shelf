import Link from "next/link";
import { analyzeText } from "@/lib/analyze";
import { RATING_UI as STATUS, RatingBadge as Badge } from "@/components/compat/rating";
import { checkCompatibility, type Rating } from "@/lib/compatibility";

/* ------------------------------------------------------------------ */
/* Example result: computed by the real engine from the cards' INCI   */
/* ------------------------------------------------------------------ */

const PRODUCTS = [
  {
    ref: "A",
    name: "Bright C + Niacinamide Serum",
    brand: "Dewline",
    type: "Serum",
    active: "Ascorbic acid · Niacinamide",
    inci: "Aqua, Ascorbic Acid, Niacinamide, Propanediol, Ferulic Acid, Tocopherol",
  },
  {
    ref: "B",
    name: "Gentle Retinoid Emulsion",
    brand: "Lumen Lab",
    type: "Treatment",
    active: "Retinol 0.3%",
    inci: "Aqua, Squalane, Glycerin, Retinol, Bisabolol, Ceramide NP",
  },
  {
    ref: "C",
    name: "Overnight AHA 10% Serum",
    brand: "Dewline",
    type: "Exfoliant",
    active: "Glycolic acid 10%",
    inci: "Aqua, Glycolic Acid, Sodium Hydroxide, Glycerin, Panthenol",
  },
];

/** Run each card's ingredient list through the same pipeline /build uses, then rate every pair. */
const PAIRS = checkCompatibility(
  PRODUCTS.map((p) => analyzeText(`Ingredients: ${p.inci}`, { id: p.ref, name: p.name, source: "manual" })),
);

type Link = { pair: string; status: Rating; reason: string };

function link(a: string, b: string): Link {
  const r = PAIRS.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
  if (!r) throw new Error(`No compatibility result for ${a} × ${b}`);
  return { pair: `${a} × ${b}`, status: r.rating, reason: r.reason };
}

function ProductSpec({ p }: { p: (typeof PRODUCTS)[number] }) {
  return (
    <article className="border border-ink bg-surface">
      <header className="flex items-center justify-between border-b border-ink">
        <span className="grid h-8 w-8 place-items-center border-r border-ink bg-ink font-mono text-xs font-bold text-bg">
          {p.ref}
        </span>
        <span className="label px-3">{p.type}</span>
      </header>
      <div className="px-3 pb-3 pt-2.5">
        <h3 className="text-lg font-semibold leading-tight">{p.name}</h3>
        <p className="label mt-1.5">{p.brand}</p>
      </div>
      <dl className="border-t border-line font-mono text-[11px] leading-snug">
        <div className="grid grid-cols-[5.5rem_1fr] border-b border-line">
          <dt className="label border-r border-line px-3 py-2 leading-snug">Key active</dt>
          <dd className="px-3 py-2 font-medium text-accent-ink">{p.active}</dd>
        </div>
        <div className="grid grid-cols-[5.5rem_1fr]">
          <dt className="label border-r border-line px-3 py-2 leading-snug">INCI</dt>
          <dd className="truncate px-3 py-2 text-muted" title={p.inci}>
            {p.inci}
          </dd>
        </div>
      </dl>
    </article>
  );
}

/** Connector between two adjacent cards: vertical on mobile, horizontal from md up. */
function Connector({ link }: { link: Link }) {
  const s = STATUS[link.status];
  return (
    <div className="flex gap-4 md:w-40 md:flex-col md:items-center md:justify-center md:gap-3 md:px-2">
      <span aria-hidden="true" className={`ml-[15px] w-0.5 shrink-0 self-stretch md:ml-0 md:h-0.5 md:w-full md:self-auto ${s.line}`} />
      <div className="py-4 md:py-0 md:text-center">
        <p className="label mb-2">{link.pair}</p>
        <Badge rating={link.status} />
        <p className="mt-2 max-w-[16rem] font-mono text-[11px] leading-relaxed text-muted md:max-w-none">{link.reason}</p>
      </div>
    </div>
  );
}

function ExampleResult() {
  const [ab, bc, ac] = [link("A", "B"), link("B", "C"), link("A", "C")];
  return (
    <figure aria-labelledby="example-caption" className="border border-ink bg-bg">
      <figcaption id="example-caption" className="flex flex-wrap items-center justify-between gap-2 border-b border-ink px-4 py-3">
        <span className="font-mono text-xs font-bold uppercase tracking-label">Example result</span>
        <span className="label">3 products · 3 pairs checked</span>
      </figcaption>

      <div className="p-4 sm:p-6">
        {/* Cards + adjacent connectors. On mobile, a bracket in the left gutter links A to C. */}
        <div className="relative pl-7 md:pl-0">
          <span
            aria-hidden="true"
            className={`absolute bottom-12 left-0 top-12 w-7 border-y-2 border-l-2 md:hidden ${STATUS[ac.status].border}`}
          />
          <div className="flex flex-col md:flex-row md:items-stretch">
            <div className="md:flex-1"><ProductSpec p={PRODUCTS[0]} /></div>
            <Connector link={ab} />
            <div className="md:flex-1"><ProductSpec p={PRODUCTS[1]} /></div>
            <Connector link={bc} />
            <div className="md:flex-1"><ProductSpec p={PRODUCTS[2]} /></div>
          </div>
        </div>

        {/* Desktop bracket under the row, from the centre of A to the centre of C (two 10rem connectors). */}
        <span
          aria-hidden="true"
          className={`mx-[calc((100%-20rem)/6)] hidden h-6 border-x-2 border-b-2 md:block ${STATUS[ac.status].border}`}
        />

        <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:gap-4 md:justify-center md:border-t-0 md:pt-2 md:text-center">
          <span className="flex items-center gap-3">
            <span className="label">{ac.pair}</span>
            <Badge rating={ac.status} />
          </span>
          <p className="font-mono text-[11px] leading-relaxed text-muted">{ac.reason}</p>
        </div>
      </div>

      <div className="grid grid-cols-3 border-t border-ink font-mono text-[11px] uppercase tracking-wider">
        {(Object.keys(STATUS) as Rating[]).map((k, i) => (
          <div key={k} className={`flex items-center gap-2 px-3 py-2.5 ${i ? "border-l border-line" : ""}`}>
            <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 ${STATUS[k].line}`} />
            <span className="text-muted">{STATUS[k].label}</span>
          </div>
        ))}
      </div>
    </figure>
  );
}

/* ------------------------------------------------------------------ */
/* How it works                                                        */
/* ------------------------------------------------------------------ */

const STEPS = [
  {
    n: "01",
    title: "Add products",
    body: "Photograph the back of each bottle or paste the ingredient list. No account needed.",
  },
  {
    n: "02",
    title: "We read the ingredients",
    body: "On-device OCR reads each label and tags the actives: retinoids, acids, vitamin C, benzoyl peroxide and more.",
  },
  {
    n: "03",
    title: "See what clashes",
    body: "Every pair gets marked works well, use apart or avoid, with a one-line reason.",
  },
];

export default function HomePage() {
  return (
    <>
      {/* Hero */}
      <section className="grid-paper border-b border-ink">
        <div className="mx-auto max-w-6xl px-4 pb-14 pt-10 sm:px-6 md:pb-20 md:pt-16">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-ink bg-bg py-2">
            <span className="eyebrow">Ingredient compatibility check</span>
            <span className="label hidden sm:inline">Ref. SH-02</span>
          </div>
          <h1 className="mt-8 max-w-3xl text-[2.75rem] font-bold leading-[0.98] sm:text-6xl lg:text-7xl">
            Do your products actually <span className="text-accent-ink">get along?</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
            Add what&apos;s on your shelf. Shelf reads every ingredient list and tells you which products work well
            together, which to use apart, and which to never mix.
          </p>
          <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center">
            <Link href="/build" className="btn-primary !px-6">
              Check my shelf
              <span aria-hidden="true">→</span>
            </Link>
            <p className="label">Free · Runs on your device · No sign-up</p>
          </div>
        </div>
      </section>

      {/* Example result */}
      <section aria-label="Example compatibility result" className="mx-auto max-w-6xl px-4 pt-14 sm:px-6 md:pt-20">
        <ExampleResult />
      </section>

      {/* How it works */}
      <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-4 pt-20 sm:px-6">
        <div className="flex items-baseline justify-between gap-4 border-b border-ink pb-3">
          <h2 className="text-3xl font-bold sm:text-4xl">How it works</h2>
          <span className="label">3 steps</span>
        </div>
        <ol className="grid border-b border-line md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li
              key={s.n}
              className={`py-6 md:px-6 md:py-8 ${i ? "border-t border-line md:border-l md:border-t-0" : ""} ${i === 0 ? "md:pl-0" : ""}`}
            >
              <p className="font-mono text-xs font-bold uppercase tracking-label text-accent-ink">Step {s.n}</p>
              <h3 className="mt-3 text-xl font-semibold">{s.title}</h3>
              <p className="mt-2 leading-relaxed text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
        <div className="mt-10">
          <Link href="/build" className="btn-primary !px-6">
            Check my shelf
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>
    </>
  );
}
