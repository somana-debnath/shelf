import Link from "next/link";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-ink bg-bg">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" aria-label="Shelf home" className="flex items-center gap-3">
          <Logo />
          <span className="label hidden border-l border-line pl-3 sm:inline">Compatibility check</span>
        </Link>
        <nav className="flex items-center gap-2" aria-label="Main">
          <Link
            href="/#how"
            className="hidden min-h-[44px] items-center px-3 font-mono text-xs uppercase tracking-label text-muted hover:text-ink md:inline-flex"
          >
            How it works
          </Link>
          <Link href="/build" className="btn-primary !px-3 sm:!px-4">
            Check my shelf
          </Link>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
