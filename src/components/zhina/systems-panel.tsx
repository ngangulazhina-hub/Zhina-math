import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { solveProblem } from "@/lib/math/solve";
import { useZhina } from "@/lib/zhina/store";
import { inputClass, Work } from "./bits";

const PRESETS: { label: string; rows: string[] }[] = [
  { label: "2×2", rows: ["2x + y = 7", "x - y = 1"] },
  { label: "3×3", rows: ["x + y + z = 6", "2x - y + z = 3", "x + 2y - z = 2"] },
  { label: "No solution", rows: ["x + y = 1", "x + y = 4"] },
];

export function SystemsPanel() {
  const angle = useZhina((s) => s.angle);
  const [rows, setRows] = useState<string[]>(PRESETS[0]!.rows);

  const key = rows.map((row) => row.trim()).filter(Boolean).join("\n");
  const outcome = useMemo(() => {
    if (!key.includes("\n")) return null;
    return solveProblem(key, angle);
  }, [key, angle]);

  function setRow(index: number, value: string) {
    setRows((current) => current.map((row, i) => (i === index ? value : row)));
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
      <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <h2 className="font-display text-2xl">System of equations</h2>
        <p className="mt-1 text-sm text-pretty text-muted">
          Linear equations, one per row. Zhina lines them up and eliminates, up to four unknowns.
        </p>
        <div className="mt-4 flex flex-col gap-3">
          {rows.map((row, index) => (
            <label key={index} className="block">
              <span className="mb-1.5 block text-sm text-muted">Equation {index + 1}</span>
              <input
                value={row}
                onChange={(event) => setRow(index, event.target.value)}
                spellCheck={false}
                autoCapitalize="off"
                className={`${inputClass} font-display text-xl`}
                aria-label={`Equation ${index + 1}`}
              />
            </label>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            variant="line"
            size="sm"
            disabled={rows.length >= 4}
            onClick={() => setRows((current) => [...current, ""])}
          >
            Add equation
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={rows.length <= 2}
            onClick={() => setRows((current) => current.slice(0, -1))}
          >
            Remove last
          </Button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => setRows(preset.rows)}
              className="rounded-full border border-line bg-paper px-3 py-2 text-sm text-muted hover:text-ink"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </section>
      <Work
        kicker="Solution"
        answers={outcome?.ok ? outcome.answers : null}
        steps={outcome?.ok ? outcome.steps : []}
        error={outcome && !outcome.ok ? outcome.error : null}
        note={outcome?.ok ? outcome.note : undefined}
        hint={!key.includes("\n") ? "Enter at least two equations." : undefined}
      />
    </div>
  );
}
