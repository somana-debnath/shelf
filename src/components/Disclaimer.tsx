/** Pharmacy-label style caution box. */
export function Disclaimer({ className = "" }: { className?: string }) {
  return (
    <div className={`border border-ink text-left ${className}`} role="note">
      <p className="flex items-center gap-2 border-b border-ink bg-ink px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-label text-bg">
        <span aria-hidden="true">⚠</span> Caution
      </p>
      <p className="px-3 py-3 font-mono text-xs leading-relaxed text-muted">
        <span className="font-bold text-ink">General guidance, not dermatological advice.</span>{" "}
        Shelf reads labels automatically and can make mistakes. Patch test new products, and talk to a
        dermatologist or pharmacist about prescription treatments, pregnancy, or any skin condition.
      </p>
    </div>
  );
}
