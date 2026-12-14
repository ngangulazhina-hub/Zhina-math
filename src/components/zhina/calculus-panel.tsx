import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { differentiate, integrate } from "@/lib/math/calculus";
import { Examples, Field, inputClass } from "./bits";
import { Work } from "./bits";

type Job = "diff" | "int";

const PRESETS: { label: string; expr: string; job: Job; lower: string; upper: string }[] = [
  { label: "x³ + 2x", expr: "x^3 + 2x", job: "diff", lower: "", upper: "" },
  { label: "3x² − 4", expr: "3x^2 - 4", job: "int", lower: "", upper: "" },
  { label: "∫ sin from 0 to π", expr: "sin(x)", job: "int", lower: "0", upper: "pi" },
];

export function CalculusPanel() {
  const [expr, setExpr] = useState("x^3 + 2x");
  const [variable, setVariable] = useState("x");
  const [job, setJob] = useState<Job>("diff");
  const [lower, setLower] = useState("");
  const [upper, setUpper] = useState("");

  const outcome = useMemo(() => {
    if (job === "diff") return differentiate(expr, variable);
    return integrate(expr, variable, lower, upper);
  }, [expr, variable, job, lower, upper]);

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
      <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <h2 className="font-display text-2xl">Derivative or integral</h2>
        <p className="mt-1 text-sm text-pretty text-muted">
          Polynomials are done exactly, with each term shown. Other functions can be integrated between two bounds.
        </p>
        <div className="mt-4 flex gap-2">
          <Button variant={job === "diff" ? "primary" : "line"} onClick={() => setJob("diff")}>
            Derivative
          </Button>
          <Button variant={job === "int" ? "primary" : "line"} onClick={() => setJob("int")}>
            Integral
          </Button>
        </div>
        <label className="mt-4 block">
          <span className="mb-1.5 block text-sm text-muted">Expression</span>
          <input
            value={expr}
            onChange={(event) => setExpr(event.target.value)}
            spellCheck={false}
            className={`${inputClass} font-display text-xl`}
            aria-label="Expression to differentiate or integrate"
          />
        </label>
        <div className="mt-3 grid grid-cols-3 gap-3">
          <Field label="Variable">
            <input value={variable} onChange={(event) => setVariable(event.target.value)} className={inputClass} />
          </Field>
          <Field label="Lower">
            <input
              value={lower}
              disabled={job !== "int"}
              placeholder="optional"
              onChange={(event) => setLower(event.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Upper">
            <input
              value={upper}
              disabled={job !== "int"}
              placeholder="optional"
              onChange={(event) => setUpper(event.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
        <div className="mt-4">
          <Examples
            items={PRESETS.map((item) => item.label)}
            onPick={(label) => {
              const preset = PRESETS.find((item) => item.label === label);
              if (!preset) return;
              setExpr(preset.expr);
              setJob(preset.job);
              setLower(preset.lower);
              setUpper(preset.upper);
            }}
          />
        </div>
      </section>
      <Work
        kicker={job === "diff" ? "Derivative" : "Integral"}
        answers={outcome.ok ? outcome.answers : null}
        steps={outcome.ok ? outcome.steps : []}
        error={outcome.ok ? null : outcome.error}
        note={outcome.ok ? outcome.note : undefined}
      />
    </div>
  );
}
