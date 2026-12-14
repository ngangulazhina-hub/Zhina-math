import { useEffect, useMemo, useState } from "react";
import { evaluateExpr, freeSymbols } from "@/lib/math/engine";
import { convertUnit, UNIT_GROUPS } from "@/lib/math/tools";
import { useZhina } from "@/lib/zhina/store";
import { classifyError, Examples, stripTrailingEquals, Work } from "./bits";
import { Keypad } from "./keypad";

const EXAMPLES = ["sin(30)", "sqrt(2)", "log(1000)", "2^10", "(1+2i)^2", "15%*80"];

function ansToken(text: string): string {
  if (/[+−\-/\s]/.test(text) && !text.startsWith("(")) return `(${text})`;
  return text;
}

function pushNumber(current: string, token: string): string {
  if (token === "-") return current.startsWith("-") ? current.slice(1) : `-${current}`;
  if (token === ".") {
    if (current.includes(".")) return current;
    if (current === "" || current === "-") return `${current}0.`;
    return `${current}.`;
  }
  if (!/^\d$/.test(token)) return current;
  if (current === "0") return token;
  if (current === "-0") return `-${token}`;
  return current + token;
}

export function CalculatePanel() {
  const angle = useZhina((s) => s.angle);
  const pending = useZhina((s) => s.pending);
  const remember = useZhina((s) => s.remember);
  const [view, setView] = useState<"scientific" | "units">("scientific");
  const [expr, setExpr] = useState("sin(30)");
  const [ans, setAns] = useState("0");
  const [unitValue, setUnitValue] = useState("100");
  const [fromUnit, setFromUnit] = useState("cm");
  const [toUnit, setToUnit] = useState("m");

  useEffect(() => {
    if (pending?.mode === "calculate") {
      setView("scientific");
      setExpr(pending.input);
    }
  }, [pending]);

  const computed = useMemo(() => {
    const raw = stripTrailingEquals(expr).trim();
    if (!raw) return { kind: "empty" as const };
    try {
      const symbols = freeSymbols(raw);
      if (symbols.length > 0) return { kind: "need" as const, missing: symbols };
      const data = evaluateExpr(raw, angle);
      return { kind: "ok" as const, data };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Couldn't compute that.";
      return classifyError(message) === "typing"
        ? { kind: "typing" as const, message }
        : { kind: "error" as const, message };
    }
  }, [expr, angle]);

  const units = useMemo(() => {
    const n = Number(unitValue);
    if (!Number.isFinite(n) || unitValue === "" || unitValue === "-" || unitValue === "." || unitValue === "-.") {
      return { ok: false as const, error: "Enter a number to convert." };
    }
    return convertUnit(n, fromUnit, toUnit);
  }, [unitValue, fromUnit, toUnit]);

  useEffect(() => {
    if (computed.kind === "ok") setAns(computed.data.text);
  }, [computed]);

  function commit() {
    if (computed.kind !== "ok") return;
    remember({ mode: "calculate", input: expr.trim(), output: computed.data.text });
  }

  function insertExpr(token: string) {
    setExpr((current) => current + token);
  }

  const scientificWork = (
    <Work
      kicker={computed.kind === "ok" ? computed.data.expr : "Result"}
      answers={computed.kind === "ok" ? [computed.data.text] : null}
      steps={computed.kind === "ok" ? computed.data.steps : []}
      error={computed.kind === "error" ? computed.message : null}
      hint={
        computed.kind === "need"
          ? `${computed.missing.join(" and ")} isn't a number. Open Solve or Systems.`
          : computed.kind === "typing"
            ? "Keep going."
            : undefined
      }
      note={
        computed.kind === "ok" && computed.data.steps.length === 0 ? "That value is already simplified." : undefined
      }
    />
  );

  const unitsWork = (
    <Work
      kicker="Converted"
      answers={units.ok ? units.answers : null}
      steps={units.ok ? units.steps : []}
      error={units.ok ? null : units.error}
      note={units.ok ? units.note : undefined}
    />
  );

  return (
    <div id="calc" className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
      <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 lg:col-start-1 lg:row-start-1">
        <div className="flex rounded-full border border-line bg-paper p-1" role="tablist" aria-label="Calculator">
          <button
            type="button"
            role="tab"
            aria-selected={view === "scientific"}
            onClick={() => setView("scientific")}
            className={`h-10 flex-1 rounded-full text-sm font-medium ${view === "scientific" ? "bg-primary text-surface" : "text-muted"}`}
          >
            Scientific
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "units"}
            onClick={() => setView("units")}
            className={`h-10 flex-1 rounded-full text-sm font-medium ${view === "units" ? "bg-primary text-surface" : "text-muted"}`}
          >
            Units
          </button>
        </div>

        {view === "scientific" ? (
          <>
            <p className="mt-4 text-sm text-muted">{angle === "deg" ? "Expression · degrees" : "Expression · radians"}</p>
            <p className="mt-1 min-h-12 break-all font-display text-3xl leading-tight text-ink" aria-live="polite">
              {expr || <span className="text-muted/40">0</span>}
            </p>
            <div className="mt-3">
              <Examples
                items={EXAMPLES}
                onPick={(next) => {
                  setExpr(next);
                }}
              />
            </div>
          </>
        ) : (
          <>
            <p className="mt-4 text-sm text-muted">Value</p>
            <p className="mt-1 min-h-12 font-display text-3xl leading-tight text-ink tabular-nums" aria-live="polite">
              {unitValue || <span className="text-muted/40">0</span>}
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <UnitSelect label="From" value={fromUnit} onChange={setFromUnit} />
              <UnitSelect label="To" value={toUnit} onChange={setToUnit} />
            </div>
          </>
        )}
      </section>

      <div className="order-3 lg:col-start-1 lg:row-start-2">
        {view === "scientific" ? (
          <Keypad
            onInsert={insertExpr}
            onClear={() => setExpr("")}
            onBackspace={() => setExpr((current) => current.slice(0, -1))}
            onEquals={() => {
              if (computed.kind === "ok") commit();
            }}
            onAns={() => insertExpr(ansToken(ans))}
          />
        ) : (
          <Keypad
            digitsOnly
            onInsert={(token) => setUnitValue((current) => pushNumber(current, token))}
            onClear={() => setUnitValue("")}
            onBackspace={() => setUnitValue((current) => current.slice(0, -1))}
            onEquals={() => undefined}
            onAns={() => undefined}
          />
        )}
      </div>

      <div className="order-2 lg:col-start-2 lg:row-start-1 lg:row-span-2">
        {view === "scientific" ? scientificWork : unitsWork}
      </div>
    </div>
  );
}

function UnitSelect({ label, value, onChange }: { label: string; value: string; onChange: (next: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm text-muted">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 w-full rounded-xl border border-line bg-paper px-3 text-base text-ink outline-none"
      >
        {UNIT_GROUPS.map((group) => (
          <optgroup key={group.name} label={group.name}>
            {group.units.map((unit) => (
              <option key={unit.id} value={unit.id}>
                {unit.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
