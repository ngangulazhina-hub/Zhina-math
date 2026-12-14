import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useZhina } from "@/lib/zhina/store";
import type { AngleMode } from "@/lib/math/types";
import { inputClass } from "./bits";
import { GraphCard, type Frame } from "./graph-card";

const DOTS = ["bg-primary", "bg-ink", "bg-muted"];

function trigFrame(angle: AngleMode): Frame {
  return angle === "deg"
    ? { xMin: -360, xMax: 360, yMin: null, yMax: null }
    : { xMin: -2 * Math.PI, xMax: 2 * Math.PI, yMin: null, yMax: null };
}

export function GraphPanel() {
  const angle = useZhina((s) => s.angle);
  const [exprs, setExprs] = useState(["sin(x)", "cos(x)", ""]);
  const [preset, setPreset] = useState<"trig" | "algebra" | "custom">("trig");
  const [frame, setFrame] = useState<Frame>(() => trigFrame("deg"));

  useEffect(() => {
    if (preset === "trig") setFrame(trigFrame(angle));
  }, [angle, preset]);

  function setExpr(index: number, value: string) {
    setExprs((prev) => prev.map((item, i) => (i === index ? value : item)));
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
      <section className="order-2 flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 sm:p-5 lg:order-1">
        <div>
          <h2 className="font-display text-2xl">y in terms of x</h2>
          <p className="mt-1 text-sm text-pretty text-muted">
            {angle === "deg" ? "Trig functions read x in degrees." : "Trig functions read x in radians."} Up to three curves.
          </p>
        </div>
        {exprs.map((expr, index) => (
          <label key={index} className="block">
            <span className="mb-1.5 flex items-center gap-2 text-sm text-muted">
              <span className={`size-2.5 rounded-full ${DOTS[index]}`} />
              Curve {index + 1}
            </span>
            <input
              value={expr}
              onChange={(event) => setExpr(index, event.target.value)}
              placeholder={index === 0 ? "sin(x)" : "optional"}
              spellCheck={false}
              className={inputClass}
              aria-label={`Curve ${index + 1}`}
            />
          </label>
        ))}
        <div className="grid grid-cols-2 gap-2">
          <RangeField
            label="x min"
            value={frame.xMin}
            onCommit={(n) => {
              setPreset("custom");
              setFrame((prev) => (n < prev.xMax ? { ...prev, xMin: n } : prev));
            }}
          />
          <RangeField
            label="x max"
            value={frame.xMax}
            onCommit={(n) => {
              setPreset("custom");
              setFrame((prev) => (n > prev.xMin ? { ...prev, xMax: n } : prev));
            }}
          />
          <RangeField
            label="y min"
            value={frame.yMin}
            placeholder="auto"
            onCommit={(n) => {
              setPreset("custom");
              setFrame((prev) => ({ ...prev, yMin: n, yMax: prev.yMax ?? n + 2 }));
            }}
          />
          <RangeField
            label="y max"
            value={frame.yMax}
            placeholder="auto"
            onCommit={(n) => {
              setPreset("custom");
              setFrame((prev) => ({ ...prev, yMax: n, yMin: prev.yMin ?? n - 2 }));
            }}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="line"
            size="sm"
            onClick={() => {
              setPreset("trig");
              setFrame(trigFrame(angle));
            }}
          >
            Trig window
          </Button>
          <Button
            variant="line"
            size="sm"
            onClick={() => {
              setPreset("algebra");
              setFrame({ xMin: -10, xMax: 10, yMin: null, yMax: null });
            }}
          >
            −10 to 10
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setPreset("custom");
              setFrame((prev) => ({ ...prev, yMin: null, yMax: null }));
            }}
          >
            Fit y
          </Button>
        </div>
      </section>
      <div className="order-1 lg:order-2">
        <GraphCard expressions={exprs} angle={angle} frame={frame} onFrame={(next) => {
          setPreset("custom");
          setFrame(next);
        }} />
      </div>
    </div>
  );
}

function RangeField({
  label,
  value,
  placeholder,
  onCommit,
}: {
  label: string;
  value: number | null;
  placeholder?: string;
  onCommit: (n: number) => void;
}) {
  const shown = value === null ? "" : String(Number(value.toPrecision(6)));
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm text-muted">{label}</span>
      <input
        key={`${label}-${shown}`}
        defaultValue={shown}
        placeholder={placeholder}
        inputMode="decimal"
        className={inputClass}
        onBlur={(event) => {
          const text = event.target.value.trim();
          if (!text) return;
          const n = Number(text);
          if (Number.isFinite(n)) onCommit(n);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") (event.target as HTMLInputElement).blur();
        }}
      />
    </label>
  );
}
