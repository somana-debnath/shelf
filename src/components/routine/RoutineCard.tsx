"use client";

import { motion, useReducedMotion } from "framer-motion";
import { forwardRef } from "react";
import type { Flag, Routine, RoutineStep } from "@/lib/routine";
import { STEP_LABEL } from "@/lib/routine";
import { ActiveChip } from "../ActiveChip";
import { Logo } from "../Logo";

const SEVERITY: Record<Flag["severity"], { label: string; box: string; badge: string }> = {
  conflict: { label: "Conflict", box: "border-bad bg-bad-soft", badge: "border-bad bg-bad text-surface" },
  caution: { label: "Caution", box: "border-warn bg-warn-soft", badge: "border-warn bg-warn text-surface" },
  tip: { label: "Good to know", box: "border-ok bg-ok-soft", badge: "border-ok bg-ok text-surface" },
};

export const RoutineCard = forwardRef<HTMLDivElement, { routine: Routine }>(function RoutineCard({ routine }, ref) {
  const today = new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
  return (
    <div ref={ref} className="relative overflow-hidden border border-ink bg-surface p-5 sm:p-8">

      <div className="relative">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Your routine</p>
            <h2 className="mt-1 text-3xl font-bold sm:text-4xl">Morning &amp; evening</h2>
          </div>
          <p className="font-mono text-xs uppercase tracking-wider text-muted">{today}</p>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <Column title="Morning" icon="sun" steps={routine.am} empty="Add a cleanser, moisturizer and SPF for the morning." />
          <Column title="Evening" icon="moon" steps={routine.pm} empty="Add a cleanser and moisturizer for the evening." />
        </div>

        {routine.flags.length > 0 && (
          <section className="mt-6" aria-labelledby="flags-heading">
            <h3 id="flags-heading" className="border-b border-ink pb-2 text-2xl font-semibold">
              Worth knowing
            </h3>
            <ul className="mt-3 grid gap-3 md:grid-cols-2">
              {routine.flags.map((f) => (
                <FlagItem key={f.id} flag={f} />
              ))}
            </ul>
          </section>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
          <Logo className="scale-90 origin-left" />
          <p className="max-w-md text-xs leading-relaxed text-muted">
            General guidance, not dermatological advice. Patch test new products.
          </p>
        </div>
      </div>
    </div>
  );
});

function Column({ title, icon, steps, empty }: { title: string; icon: "sun" | "moon"; steps: RoutineStep[]; empty: string }) {
  const reduce = useReducedMotion();
  return (
    <section className="border border-line bg-bg p-4 sm:p-5" aria-label={`${title} routine`}>
      <div className="flex items-center gap-2">
        <span className={`grid h-9 w-9 place-items-center border ${icon === "sun" ? "border-warn bg-warn-soft text-warn" : "border-accent-ink bg-accent-soft text-accent-ink"}`}>
          {icon === "sun" ? (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 3v2M12 19v2M5.6 5.6 7 7M17 17l1.4 1.4M3 12h2M19 12h2M5.6 18.4 7 17M17 7l1.4-1.4" strokeLinecap="round" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z" strokeLinejoin="round" />
            </svg>
          )}
        </span>
        <h3 className="text-2xl font-semibold">{title}</h3>
        <span className="label ml-auto">{steps.length} steps</span>
      </div>
      {steps.length === 0 ? (
        <p className="mt-4 text-sm text-muted">{empty}</p>
      ) : (
        <ol className="mt-4 space-y-3">
          {steps.map((s, i) => (
            <motion.li
              key={`${s.productId}-${i}`}
              initial={reduce ? false : { opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: reduce ? 0 : i * 0.06 }}
              className="flex gap-3"
            >
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center bg-ink font-mono text-xs font-bold text-bg">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="label">
                  {STEP_LABEL[s.type]}
                  {s.cadence !== "daily" && (
                    <span className="chip ml-2 border-accent-ink bg-accent-soft px-1.5 py-0.5 text-accent-ink">
                      {s.cadence === "alternate-a" ? "Night A" : "Night B"}
                    </span>
                  )}
                </p>
                <p className="font-medium leading-snug">{s.name}</p>
                {(s.actives.length > 0 || s.note) && (
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {s.actives.map((a) => (
                      <ActiveChip key={a} tag={a} />
                    ))}
                    {s.note && s.cadence === "daily" && <span className="text-xs text-muted">{s.note}</span>}
                  </div>
                )}
              </div>
            </motion.li>
          ))}
        </ol>
      )}
    </section>
  );
}

function FlagItem({ flag }: { flag: Flag }) {
  const s = SEVERITY[flag.severity];
  return (
    <li className={`border p-4 ${s.box}`}>
      <div className="flex items-center gap-2">
        <span className={`chip ${s.badge}`}>{s.label}</span>
        <span className="label">
          {flag.when === "am" ? "Morning" : flag.when === "pm" ? "Evening" : "Both"}
        </span>
      </div>
      <p className="mt-2 font-semibold leading-snug">{flag.title}</p>
      <p className="mt-1 text-sm leading-relaxed text-ink/80">{flag.reason}</p>
    </li>
  );
}
