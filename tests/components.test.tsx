import { fireEvent, render, screen } from "@testing-library/react";
import { IngredientEditor } from "@/components/builder/IngredientEditor";
import { PipelineCard } from "@/components/builder/PipelineCard";
import { Disclaimer } from "@/components/Disclaimer";
import { RoutineCard } from "@/components/routine/RoutineCard";
import { analyzeText } from "@/lib/analyze";
import { buildRoutine } from "@/lib/routine";
import { applyEvent, initialRunState } from "@/lib/stageState";

describe("RoutineCard", () => {
  it("renders AM and PM steps and flags with reasons", () => {
    const routine = buildRoutine([
      { id: "c", name: "Cloud Milk Cleanser", type: "cleanser", actives: [] },
      { id: "r", name: "Retinol Serum", type: "serum", actives: ["retinoid"] },
      { id: "a", name: "AHA Serum", type: "serum", actives: ["aha"] },
    ]);
    render(<RoutineCard routine={routine} />);
    expect(screen.getByRole("region", { name: "Morning routine" })).toHaveTextContent("Cloud Milk Cleanser");
    expect(screen.getByRole("region", { name: "Evening routine" })).toHaveTextContent("Retinol Serum");
    expect(screen.getByText("Night A")).toBeInTheDocument();
    expect(screen.getByText("No SPF in your morning routine")).toBeInTheDocument();
    expect(screen.getByText(/not dermatological advice/i)).toBeInTheDocument();
  });
});

describe("IngredientEditor (manual fallback)", () => {
  it("submits the typed name and list", () => {
    const onSubmit = vi.fn();
    render(<IngredientEditor onSubmit={onSubmit} />);
    const button = screen.getByRole("button", { name: "Analyse" });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Product name/), { target: { value: "Night cream" } });
    fireEvent.change(screen.getByLabelText("Ingredient list"), { target: { value: "Water, Retinol" } });
    fireEvent.click(button);
    expect(onSubmit).toHaveBeenCalledWith("Night cream", "Water, Retinol");
  });
});

describe("PipelineCard", () => {
  it("shows streamed stage summaries and the detected actives", () => {
    let run = initialRunState();
    run = applyEvent(run, { kind: "stage-start", stage: "ocr" });
    run = applyEvent(run, { kind: "stage-done", stage: "ocr", summary: "Read 42 words" });
    run = applyEvent(run, { kind: "stage-start", stage: "type" });
    expect(run.status).toBe("running");
    const result = analyzeText("Retinol Serum\nIngredients: Water, Retinol, Squalane", { id: "x" });
    run = applyEvent(run, { kind: "done", result });
    render(
      <PipelineCard item={{ key: "x", run }} onRemove={vi.fn()} onType={vi.fn()} onRename={vi.fn()} onRetry={vi.fn()} />,
    );
    expect(screen.getByText("Read 42 words")).toBeInTheDocument();
    expect(screen.getByText("Retinoid")).toBeInTheDocument();
    expect(screen.getByRole("combobox")).toHaveValue("serum");
    expect(screen.getByRole("button", { name: /Edit the ingredient list/ })).toBeInTheDocument();
  });

  it("offers the manual fallback after an error", () => {
    const run = applyEvent(initialRunState(), { kind: "error", stage: "ocr", message: "Couldn’t read" });
    render(<PipelineCard item={{ key: "y", run }} onRemove={vi.fn()} onType={vi.fn()} onRename={vi.fn()} onRetry={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Type the ingredient list" }));
    expect(screen.getByLabelText("Ingredient list")).toBeInTheDocument();
  });
});

describe("Disclaimer", () => {
  it("states this is not dermatological advice", () => {
    render(<Disclaimer />);
    expect(screen.getByRole("note")).toHaveTextContent("General guidance, not dermatological advice.");
  });
});
