import { Disclaimer } from "./Disclaimer";
import { Logo } from "./Logo";

const SPECS = [
  ["Processing", "On device"],
  ["Uploads", "None"],
  ["Account", "Not required"],
  ["Cost", "Free"],
];

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-ink">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1fr_1.4fr] md:gap-12">
        <div>
          <Logo />
          <dl className="mt-6 border-t border-line">
            {SPECS.map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-4 border-b border-line py-2">
                <dt className="label">{k}</dt>
                <dd className="font-mono text-xs text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <Disclaimer className="self-start" />
      </div>
      <div className="border-t border-line">
        <p className="label mx-auto max-w-6xl px-4 py-4 sm:px-6">Shelf · Ingredient compatibility report</p>
      </div>
    </footer>
  );
}
