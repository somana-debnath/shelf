import { fireEvent, render, screen, within } from "@testing-library/react";
import { CompatibilityMatrix } from "@/components/compat/CompatibilityMatrix";
import { CompatibilityResults, summaryLine } from "@/components/compat/CompatibilityResults";
import { PairList } from "@/components/compat/PairList";
import { letterFor } from "@/components/compat/rating";
import type { CompatEntry } from "@/components/compat/types";
import { checkCompatibility, type CompatProduct } from "@/lib/compatibility";

// A vitamin C + niacinamide serum, a retinol and a glycolic serum: one pair of each rating.
const SHELF: CompatProduct[] = [
  {
    id: "c",
    name: "Bright C Serum",
    actives: ["vitamin-c", "niacinamide"],
    activeSources: { "vitamin-c": ["Ascorbic Acid"], niacinamide: ["Niacinamide"] },
  },
  { id: "r", name: "Retinol Emulsion", actives: ["retinoid"], activeSources: { retinoid: ["Retinol"] } },
  { id: "g", name: "Glycolic Serum", actives: ["aha"], activeSources: { aha: ["Glycolic Acid"] } },
];
const PAIRS = checkCompatibility(SHELF);
const PRODUCTS: CompatEntry[] = SHELF.map((p, i) => ({ id: p.id, name: p.name, letter: letterFor(i) }));

describe("CompatibilityMatrix", () => {
  it("puts products on both axes with a symbol cell for every off-diagonal pair", () => {
    render(<CompatibilityMatrix products={PRODUCTS} pairs={PAIRS} />);
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("columnheader")).toHaveLength(3);
    expect(within(table).getAllByRole("rowheader")).toHaveLength(3);
    // 3 products → 6 off-diagonal cells (each pair appears twice, mirrored).
    const cells = within(table).getAllByRole("button");
    expect(cells).toHaveLength(6);
    expect(screen.getAllByRole("button", { name: "Retinol Emulsion × Glycolic Serum: Avoid" })[0]).toHaveTextContent("✕");
    expect(screen.getByRole("button", { name: "Bright C Serum × Glycolic Serum: Use apart" })).toHaveTextContent("⇄");
    expect(screen.getByRole("button", { name: "Bright C Serum × Retinol Emulsion: Works well" })).toHaveTextContent("✓");
    // Mirrored cell has the same rating.
    expect(screen.getByRole("button", { name: "Glycolic Serum × Retinol Emulsion: Avoid" })).toBeInTheDocument();
  });

  it("opens the reason and the causing ingredients when a cell is clicked, and closes again", () => {
    render(<CompatibilityMatrix products={PRODUCTS} pairs={PAIRS} />);
    expect(screen.getByText(/Select a cell/)).toBeInTheDocument();

    const cell = screen.getByRole("button", { name: "Retinol Emulsion × Glycolic Serum: Avoid" });
    fireEvent.click(cell);
    expect(cell).toHaveAttribute("aria-pressed", "true");

    const detail = screen.getByRole("region", { name: "Retinol Emulsion and Glycolic Serum" });
    expect(within(detail).getByText(/speed up skin turnover/)).toBeInTheDocument();
    expect(within(detail).getByText("Retinol")).toBeInTheDocument();
    expect(within(detail).getByText("Glycolic Acid")).toBeInTheDocument();

    fireEvent.click(within(detail).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("region", { name: "Retinol Emulsion and Glycolic Serum" })).not.toBeInTheDocument();
    expect(cell).toHaveAttribute("aria-pressed", "false");
  });

  it("orients causes to the clicked cell's row and column", () => {
    render(<CompatibilityMatrix products={PRODUCTS} pairs={PAIRS} />);
    fireEvent.click(screen.getByRole("button", { name: "Glycolic Serum × Bright C Serum: Use apart" }));
    const detail = screen.getByRole("region", { name: "Glycolic Serum and Bright C Serum" });
    const rows = within(detail).getAllByRole("definition");
    expect(rows[0]).toHaveTextContent("Glycolic Acid");
    expect(rows[1]).toHaveTextContent("Ascorbic Acid");
  });
});

describe("PairList (mobile)", () => {
  it("lists every pair worst first, each with its reason", () => {
    render(<PairList products={PRODUCTS} pairs={PAIRS} />);
    const items = within(screen.getByRole("list", { name: "Pairs, worst first" })).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("Avoid");
    expect(items[0]).toHaveTextContent("Retinol Emulsion × Glycolic Serum");
    expect(items[0]).toHaveTextContent(/speed up skin turnover/);
    expect(items[1]).toHaveTextContent("Use apart");
    expect(items[1]).toHaveTextContent(/low pH/);
    expect(items[2]).toHaveTextContent("Works well");
    expect(items[2]).toHaveTextContent(/buffer retinoid dryness/);
  });

  it("shows the letters for each pair", () => {
    render(<PairList products={PRODUCTS} pairs={PAIRS} />);
    expect(screen.getByText(/B × C/)).toBeInTheDocument();
  });
});

describe("CompatibilityResults", () => {
  it("summarises counts", () => {
    expect(summaryLine(PAIRS)).toBe("3 pairs checked · 1 avoid · 1 use apart · 1 works well");
    render(<CompatibilityResults products={PRODUCTS} pairs={PAIRS} />);
    expect(screen.getByText("3 pairs checked · 1 avoid · 1 use apart · 1 works well")).toBeInTheDocument();
  });

  it("uses singular for one pair", () => {
    expect(summaryLine(PAIRS.slice(0, 1))).toBe("1 pair checked · 0 avoid · 0 use apart · 1 works well");
  });

  it("shows an empty state with no products", () => {
    render(<CompatibilityResults products={[]} pairs={[]} />);
    expect(screen.getByText("Add at least two products")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("prompts for another product when there is only one", () => {
    render(<CompatibilityResults products={PRODUCTS.slice(0, 1)} pairs={[]} pending={1} />);
    expect(screen.getByText("Add one more product to compare")).toBeInTheDocument();
    expect(screen.getByText(/gets along with Bright C Serum/)).toBeInTheDocument();
    expect(screen.getByText("Reading 1 label…")).toBeInTheDocument();
  });
});

describe("letterFor", () => {
  it("goes A…Z then AA", () => {
    expect([0, 1, 25, 26, 27].map(letterFor)).toEqual(["A", "B", "Z", "AA", "AB"]);
  });
});
