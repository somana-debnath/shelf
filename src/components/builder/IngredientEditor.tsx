"use client";

import { useId, useState } from "react";

const field =
  "w-full border border-ink bg-surface px-3 font-mono text-sm text-ink placeholder:text-muted focus-visible:outline-accent";

/** Manual fallback: type or paste an ingredient list when OCR misses something. */
export function IngredientEditor({
  initialName = "",
  initialText = "",
  submitLabel = "Analyse",
  onSubmit,
  onCancel,
}: {
  initialName?: string;
  initialText?: string;
  submitLabel?: string;
  onSubmit: (name: string, text: string) => void;
  onCancel?: () => void;
}) {
  const id = useId();
  const [name, setName] = useState(initialName);
  const [text, setText] = useState(initialText);
  const valid = text.trim().length >= 3;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSubmit(name, text);
      }}
    >
      <div>
        <label htmlFor={`${id}-name`} className="label">
          Product name <span className="normal-case tracking-normal">(optional)</span>
        </label>
        <input
          id={`${id}-name`}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Night Serum"
          className={`mt-2 min-h-[44px] ${field}`}
        />
      </div>
      <div>
        <label htmlFor={`${id}-text`} className="label">
          Ingredient list
        </label>
        <p id={`${id}-hint`} className="mt-1.5 text-xs leading-relaxed text-muted">
          Paste from the brand’s website or type it out, separated by commas. Including the product type
          (e.g. “serum”, “SPF 30”) helps.
        </p>
        <textarea
          id={`${id}-text`}
          aria-describedby={`${id}-hint`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={5}
          placeholder="Aqua, Glycerin, Niacinamide, Retinol, …"
          className={`mt-2 py-3 leading-relaxed ${field}`}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={!valid} className="btn-primary">
          {submitLabel}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="btn-ghost">
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
