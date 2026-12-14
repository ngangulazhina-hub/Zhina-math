import { useEffect, useMemo, useState } from "react";
import { solveProblem } from "@/lib/math/solve";
import { useZhina } from "@/lib/zhina/store";
import { classifyError, Examples, ExprArea, inputClass, useExpressionField, Work } from "./bits";
import { Keypad } from "./keypad";

const EXAMPLES = ["x^2 - 5x + 6 = 0", "2x + 5 = 13", "sin(x) = 1/2", "|2x - 4| = 6", "2x + 3 < 11"];

export function SolvePanel() {
  const angle = useZhina((s) => s.angle);
  const pending = useZhina((s) => s.pending);
  const remember = useZhina((s) => s.remember);
  const field = useExpressionField("x^2 - 5x + 6 = 0");
  const [variable, setVariable] = useState("");
  const [ans, setAns] = useState("0");

  useEffect(() => {
    if (pending?.mode === "solve") field.replace(pending.input);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);

  const computed = useMemo(() => {
    const expr = field.value.trim();
    if (!expr) return { kind: "empty" as const };
    const outcome = solveProblem(expr, angle, variable.trim() || undefined);
    if (!outcome.ok) {
      return classifyError(outcome.error) === "typing"
        ? { kind: "typing" as const, message: outcome.error }
        : { kind: "error" as const, message: outcome.error };
    }
    return { kind: "ok" as const, outcome };
  }, [field.value, angle, variable]);

  useEffect(() => {
    if (computed.kind === "ok") setAns(computed.outcome.answers[0] ?? computed.outcome.headline);
  }, [computed]);

  function commit() {
    if (computed.kind !== "ok") return;
    remember({
      mode: "solve",
      input: field.value.trim(),
      output: computed.outcome.answers.join(" · "),
    });
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
      <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 lg:col-start-1 lg:row-start-1">
          <ExprArea
            label="Equation, inequality, or system"
            areaRef={field.ref}
            value={field.value}
            aria-label="Equation"
            onChange={(event) => field.setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                commit();
              }
            }}
          />
          <label className="mt-3 block max-w-40">
            <span className="mb-1.5 block text-sm text-muted">Solve for</span>
            <input
              value={variable}
              onChange={(event) => setVariable(event.target.value)}
              placeholder="auto"
              className={inputClass}
              aria-label="Variable"
            />
          </label>
          <div className="mt-4">
            <Examples items={EXAMPLES} onPick={field.replace} />
          </div>
        </section>
        <div className="order-3 lg:col-start-1 lg:row-start-2">
          <Keypad
            onInsert={field.insert}
            onClear={() => field.replace("")}
            onBackspace={field.backspace}
            onEquals={() => field.insert(" = ")}
            onAns={() => field.insert(ans)}
          />
        </div>
      <div className="order-2 lg:col-start-2 lg:row-start-1 lg:row-span-2">
        <Work
          kicker={angle === "deg" ? "Solution · degrees" : "Solution · radians"}
          answers={computed.kind === "ok" ? computed.outcome.answers : null}
          steps={computed.kind === "ok" ? computed.outcome.steps : []}
          error={computed.kind === "error" ? computed.message : null}
          note={computed.kind === "ok" ? computed.outcome.note : undefined}
          hint={computed.kind === "typing" ? "Keep typing the equation." : "Write an equation to see the steps."}
        />
      </div>
    </div>
  );
}
