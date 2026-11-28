/** Wordmark: a square specimen box holding three "bottles", one in cobalt. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg viewBox="0 0 28 28" className="h-7 w-7 shrink-0" aria-hidden="true">
        <rect x="0.5" y="0.5" width="27" height="27" fill="none" className="stroke-ink" strokeWidth="1" />
        <rect x="6" y="9" width="4" height="13" className="fill-ink" />
        <rect x="12" y="5" width="4" height="17" className="fill-accent" />
        <rect x="18" y="12" width="4" height="10" className="fill-ink" />
        <rect x="4" y="22" width="20" height="1" className="fill-ink" />
      </svg>
      <span className="font-display text-xl font-bold leading-none tracking-tight">Shelf</span>
    </span>
  );
}
