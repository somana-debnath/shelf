// @vitest-environment node
import fs from "node:fs";
import path from "node:path";

/** Parse the RGB channel tokens for :root (light) and .dark from globals.css. */
function tokens(block: "light" | "dark"): Record<string, number[]> {
  const css = fs.readFileSync(path.resolve(__dirname, "../src/app/globals.css"), "utf8");
  const re = block === "light" ? /:root\s*\{([^}]*)\}/ : /\.dark\s*\{([^}]*)\}/;
  const body = re.exec(css)![1];
  return Object.fromEntries(
    [...body.matchAll(/--([\w-]+):\s*(\d+)\s+(\d+)\s+(\d+)/g)].map((m) => [m[1], [+m[2], +m[3], +m[4]]]),
  );
}

const lum = (c: number[]) => {
  const [r, g, b] = c.map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: number[], b: number[]) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

/** Every foreground/background pairing the UI uses for text. */
const PAIRS: [string, string][] = [
  // Ink, paper and muted text on every surface.
  ["ink", "bg"],
  ["ink", "surface"],
  ["ink", "surface-2"],
  ["bg", "ink"],
  ["muted", "bg"],
  ["muted", "surface"],
  ["muted", "surface-2"],
  // Cobalt accent.
  ["accent-ink", "bg"],
  ["accent-ink", "surface"],
  ["accent-ink", "accent-soft"],
  ["on-accent", "accent"],
  // Compatibility statuses: text on page, text on soft fills, and surface text on solid fills.
  ["ok", "bg"],
  ["ok", "surface"],
  ["ok", "ok-soft"],
  ["warn", "bg"],
  ["warn", "surface"],
  ["warn", "warn-soft"],
  ["bad", "bg"],
  ["bad", "surface"],
  ["bad", "bad-soft"],
  ["muted", "ok-soft"],
  ["muted", "warn-soft"],
  ["muted", "bad-soft"],
  ["surface", "ok"],
  ["surface", "warn"],
  ["surface", "bad"],
];

describe.each(["light", "dark"] as const)("WCAG AA contrast (%s)", (mode) => {
  const t = tokens(mode);
  it.each(PAIRS)("%s on %s is at least 4.5:1", (fg, bg) => {
    expect(ratio(t[fg], t[bg])).toBeGreaterThanOrEqual(4.5);
  });
});
