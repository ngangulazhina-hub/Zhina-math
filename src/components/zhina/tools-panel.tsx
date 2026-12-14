import { useMemo, useState, type ReactNode } from "react";
import {
  baseConvert,
  combinatorics,
  exactCircle,
  percentChange,
  percentOf,
  statsReport,
  whatPercent,
} from "@/lib/math/tools";
import type { Outcome } from "@/lib/math/types";
import { useZhina } from "@/lib/zhina/store";
import { formatNumberRich } from "@/lib/math/format";
import { Field, inputClass, Work } from "./bits";

function parseNum(raw: string): number | null {
  if (!raw.trim()) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function Screen({
  title,
  lede,
  children,
  outcome,
}: {
  title: string;
  lede: string;
  children: ReactNode;
  outcome: Outcome;
}) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
      <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <h2 className="font-display text-2xl">{title}</h2>
        <p className="mt-1 text-sm text-pretty text-muted">{lede}</p>
        <div className="mt-4">{children}</div>
      </section>
      <Work
        kicker={title}
        answers={outcome.ok ? outcome.answers : null}
        steps={outcome.ok ? outcome.steps : []}
        error={outcome.ok ? null : outcome.error}
        note={outcome.ok ? outcome.note : undefined}
      />
    </div>
  );
}

export function TrigPanel() {
  const angle = useZhina((s) => s.angle);
  const [angleValue, setAngleValue] = useState("30");
  const outcome = useMemo<Outcome>(() => {
    const n = parseNum(angleValue);
    if (n === null) return { ok: false, error: "Enter an angle." };
    const exact = exactCircle(n, angle);
    const other =
      angle === "deg" ? `${formatNumberRich((n * Math.PI) / 180)} rad` : `${formatNumberRich((n * 180) / Math.PI)}°`;
    return {
      ok: true,
      headline: `sin = ${exact.sin}`,
      answers: [`sin = ${exact.sin}`, `cos = ${exact.cos}`, `tan = ${exact.tan}`],
      note: `Same angle: ${other}. Standard angles stay exact; the rest are decimals.`,
      steps: [
        {
          title: "Read the angle",
          body:
            angle === "deg"
              ? "The degree switch is on, so this number is in degrees."
              : "The radian switch is on, so this number is in radians.",
          expr: other,
        },
        {
          title: "Reference angle",
          body: "Sine, cosine, and tangent come from the reference angle, with the quadrant setting the signs.",
          expr: `sin = ${exact.sin}`,
        },
        {
          title: "Cosine and tangent",
          body: "Cosine is the adjacent ratio. Tangent is sine divided by cosine.",
          expr: `cos = ${exact.cos}\ntan = ${exact.tan}`,
        },
      ],
    };
  }, [angle, angleValue]);

  return (
    <Screen title="Trig" lede="Exact values for sine, cosine, and tangent." outcome={outcome}>
      <Field label={angle === "deg" ? "Angle in degrees" : "Angle in radians"}>
        <input
          value={angleValue}
          onChange={(event) => setAngleValue(event.target.value)}
          inputMode="decimal"
          className={`${inputClass} font-display text-xl`}
        />
      </Field>
      <div className="mt-3 flex flex-wrap gap-2">
        {(angle === "deg" ? ["0", "30", "45", "60", "90", "180"] : ["0", "pi/6", "pi/4", "pi/3", "pi/2"]).map((item) => (
          <button
            key={item}
            type="button"
            className="rounded-full border border-line bg-paper px-3 py-2 text-sm text-muted hover:text-ink"
            onClick={() => {
              if (angle === "deg") {
                setAngleValue(item);
                return;
              }
              const map: Record<string, string> = {
                "0": "0",
                "pi/6": String(Math.PI / 6),
                "pi/4": String(Math.PI / 4),
                "pi/3": String(Math.PI / 3),
                "pi/2": String(Math.PI / 2),
              };
              setAngleValue(map[item] ?? item);
            }}
          >
            {item}
          </button>
        ))}
      </div>
    </Screen>
  );
}

export function PercentPanel() {
  const [mode, setMode] = useState<"of" | "what" | "change">("of");
  const [p1, setP1] = useState("15");
  const [p2, setP2] = useState("80");
  const labels = mode === "of" ? ["Percent", "Of"] : mode === "what" ? ["Part", "Whole"] : ["From", "To"];
  const outcome = useMemo<Outcome>(() => {
    const a = parseNum(p1);
    const b = parseNum(p2);
    if (a === null || b === null) return { ok: false, error: "Enter both numbers." };
    if (mode === "of") return percentOf(a, b);
    if (mode === "what") return whatPercent(a, b);
    return percentChange(a, b);
  }, [mode, p1, p2]);

  return (
    <Screen title="Percent" lede="Find a percent of a number, the percent itself, or the change." outcome={outcome}>
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["of", "Percent of"],
            ["what", "What percent"],
            ["change", "Percent change"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setMode(id)}
            className={`h-10 rounded-full px-3 text-sm ${mode === id ? "bg-primary text-surface" : "border border-line text-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Field label={labels[0]!}>
          <input value={p1} onChange={(event) => setP1(event.target.value)} inputMode="decimal" className={inputClass} />
        </Field>
        <Field label={labels[1]!}>
          <input value={p2} onChange={(event) => setP2(event.target.value)} inputMode="decimal" className={inputClass} />
        </Field>
      </div>
    </Screen>
  );
}

export function BasesPanel() {
  const [baseValue, setBaseValue] = useState("255");
  const [fromBase, setFromBase] = useState("10");
  const [toBase, setToBase] = useState("16");
  const outcome = useMemo<Outcome>(() => {
    const from = parseNum(fromBase);
    const to = parseNum(toBase);
    if (from === null || to === null) return { ok: false, error: "Bases need to be numbers." };
    return baseConvert(baseValue, from, to);
  }, [baseValue, fromBase, toBase]);

  return (
    <Screen title="Bases" lede="Convert a whole number between bases, with the remainders written out." outcome={outcome}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Number">
          <input value={baseValue} onChange={(event) => setBaseValue(event.target.value)} spellCheck={false} className={inputClass} />
        </Field>
        <Field label="From base">
          <input value={fromBase} onChange={(event) => setFromBase(event.target.value)} inputMode="numeric" className={inputClass} />
        </Field>
        <Field label="To base">
          <input value={toBase} onChange={(event) => setToBase(event.target.value)} inputMode="numeric" className={inputClass} />
        </Field>
      </div>
    </Screen>
  );
}

export function CountPanel() {
  const [nCount, setNCount] = useState("5");
  const [rCount, setRCount] = useState("2");
  const outcome = useMemo<Outcome>(() => {
    const n = parseNum(nCount);
    const r = parseNum(rCount);
    if (n === null || r === null) return { ok: false, error: "Enter n and r." };
    return combinatorics(n, r);
  }, [nCount, rCount]);

  return (
    <Screen title="Counting" lede="Factorials, permutations, and combinations." outcome={outcome}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="n items">
          <input value={nCount} onChange={(event) => setNCount(event.target.value)} inputMode="numeric" className={inputClass} />
        </Field>
        <Field label="choose r">
          <input value={rCount} onChange={(event) => setRCount(event.target.value)} inputMode="numeric" className={inputClass} />
        </Field>
      </div>
    </Screen>
  );
}

export function StatsPanel() {
  const [stats, setStats] = useState("2, 4, 4, 4, 5, 5, 7, 9");
  const outcome = useMemo(() => statsReport(stats), [stats]);

  return (
    <Screen title="Stats" lede="Mean, median, mode, and spread for a list of numbers." outcome={outcome}>
      <label className="block">
        <span className="mb-1.5 block text-sm text-muted">Numbers, separated by commas or spaces</span>
        <textarea
          value={stats}
          onChange={(event) => setStats(event.target.value)}
          rows={4}
          className="w-full resize-none rounded-xl border border-line bg-paper px-3 py-3 text-base text-ink outline-none"
        />
      </label>
    </Screen>
  );
}
