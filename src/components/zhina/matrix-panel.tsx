import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { evaluateExpr } from "@/lib/math/engine";
import { runMatrix, type MatrixAction } from "@/lib/math/matrix";
import type { Outcome } from "@/lib/math/types";
import { useZhina } from "@/lib/zhina/store";
import { Work } from "./bits";

const ACTIONS: { id: MatrixAction; label: string; needsB: boolean }[] = [
  { id: "analyze", label: "Analyze", needsB: false },
  { id: "inverse", label: "Inverse", needsB: false },
  { id: "transpose", label: "Transpose", needsB: false },
  { id: "rref", label: "RREF", needsB: false },
  { id: "eigen", label: "Eigenvalues", needsB: false },
  { id: "add", label: "A + B", needsB: true },
  { id: "sub", label: "A − B", needsB: true },
  { id: "mul", label: "A × B", needsB: true },
];

function blank(rows: number, cols: number, seed: string[][]): string[][] {
  return Array.from({ length: rows }, (_, i) =>
    Array.from({ length: cols }, (_, j) => seed[i]?.[j] ?? (i === j ? "1" : "0")),
  );
}

function parseGrid(cells: string[][], angle: "deg" | "rad"): number[][] | string {
  const rows: number[][] = [];
  for (const row of cells) {
    const nums: number[] = [];
    for (const cell of row) {
      const text = cell.trim();
      if (!text) return "Fill every cell. Fractions and π are fine.";
      try {
        const value = evaluateExpr(text, angle).value;
        if (typeof value !== "number" || !Number.isFinite(value)) return `“${text}” needs to be a real number.`;
        nums.push(value);
      } catch (err) {
        return err instanceof Error ? err.message : "Couldn't read a cell.";
      }
    }
    rows.push(nums);
  }
  return rows;
}

export function MatrixPanel() {
  const angle = useZhina((s) => s.angle);
  const [a, setA] = useState<string[][]>([
    ["1", "2"],
    ["3", "4"],
  ]);
  const [b, setB] = useState<string[][]>([
    ["5", "6"],
    ["7", "8"],
  ]);
  const [showB, setShowB] = useState(false);
  const [action, setAction] = useState<MatrixAction>("analyze");

  const outcome = useMemo<Outcome>(() => {
    const A = parseGrid(a, angle);
    if (typeof A === "string") return { ok: false, error: A };
    if (ACTIONS.find((item) => item.id === action)?.needsB) {
      const B = parseGrid(b, angle);
      if (typeof B === "string") return { ok: false, error: B };
      return runMatrix(action, A, B);
    }
    return runMatrix(action, A);
  }, [a, b, action, angle]);

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
      <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl">Matrix A</h2>
            <p className="mt-1 text-sm text-muted">Determinant, inverse, row reduction, eigenvalues, and arithmetic.</p>
          </div>
          <SizeControl
            rows={a.length}
            cols={a[0]?.length ?? 1}
            onChange={(rows, cols) => setA((prev) => blank(rows, cols, prev))}
          />
        </div>
        <Grid label="A" cells={a} onChange={setA} />
        <div className="mt-4 flex flex-wrap gap-2">
          {ACTIONS.map((item) => (
            <Button
              key={item.id}
              variant={action === item.id ? "primary" : "line"}
              size="sm"
              onClick={() => {
                setAction(item.id);
                if (item.needsB) setShowB(true);
              }}
            >
              {item.label}
            </Button>
          ))}
        </div>
        <button
          type="button"
          className="mt-4 text-sm font-medium text-muted hover:text-ink"
          onClick={() => setShowB((value) => !value)}
        >
          {showB ? "Hide matrix B" : "Add matrix B"}
        </button>
        {showB ? (
          <div className="mt-4 border-t border-line pt-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="font-display text-2xl">Matrix B</h2>
              <SizeControl
                rows={b.length}
                cols={b[0]?.length ?? 1}
                onChange={(rows, cols) => setB((prev) => blank(rows, cols, prev))}
              />
            </div>
            <Grid label="B" cells={b} onChange={setB} />
          </div>
        ) : null}
      </section>
      <Work
        kicker={ACTIONS.find((item) => item.id === action)?.label ?? "Matrix"}
        answers={outcome.ok ? outcome.answers : null}
        steps={outcome.ok ? outcome.steps : []}
        error={outcome.ok ? null : outcome.error}
        note={outcome.ok ? outcome.note : undefined}
      />
    </div>
  );
}

function SizeControl({
  rows,
  cols,
  onChange,
}: {
  rows: number;
  cols: number;
  onChange: (rows: number, cols: number) => void;
}) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <Stepper label="rows" value={rows} onChange={(next) => onChange(next, cols)} />
      <span className="text-muted">×</span>
      <Stepper label="columns" value={cols} onChange={(next) => onChange(rows, next)} />
    </div>
  );
}

function Stepper({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center overflow-hidden rounded-xl border border-line">
      <button
        type="button"
        className="size-11 text-lg text-ink"
        aria-label={`Fewer ${label}`}
        onClick={() => onChange(Math.max(1, value - 1))}
      >
        −
      </button>
      <span className="w-6 text-center tabular-nums">{value}</span>
      <button
        type="button"
        className="size-11 text-lg text-ink"
        aria-label={`More ${label}`}
        onClick={() => onChange(Math.min(5, value + 1))}
      >
        +
      </button>
    </div>
  );
}

function Grid({
  label,
  cells,
  onChange,
}: {
  label: string;
  cells: string[][];
  onChange: (next: string[][]) => void;
}) {
  const cols = cells[0]?.length ?? 1;
  const columns =
    cols === 1 ? "grid-cols-1" : cols === 2 ? "grid-cols-2" : cols === 3 ? "grid-cols-3" : cols === 4 ? "grid-cols-4" : "grid-cols-5";
  return (
    <div className={`mt-3 grid gap-2 ${columns}`}>
      {cells.flatMap((row, i) =>
        row.map((cell, j) => (
          <input
            key={`${label}-${i}-${j}`}
            value={cell}
            aria-label={`${label} row ${i + 1} column ${j + 1}`}
            onChange={(event) => {
              const next = cells.map((line) => line.slice());
              next[i]![j] = event.target.value;
              onChange(next);
            }}
            className="h-11 w-full rounded-xl border border-line bg-paper text-center font-display text-lg text-ink outline-none"
            inputMode="text"
          />
        )),
      )}
    </div>
  );
}
