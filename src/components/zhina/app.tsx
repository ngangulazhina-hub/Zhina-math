import { useEffect, useState } from "react";
import { useZhina, type HistMode } from "@/lib/zhina/store";
import { CalculatePanel } from "./calculate-panel";
import { CalculusPanel } from "./calculus-panel";
import { GraphPanel } from "./graph-panel";
import { HowTo } from "./bits";
import { MatrixPanel } from "./matrix-panel";
import { SolvePanel } from "./solve-panel";
import { SystemsPanel } from "./systems-panel";
import { BasesPanel, CountPanel, PercentPanel, StatsPanel, TrigPanel } from "./tools-panel";

type Mode = HistMode | "systems" | "graph" | "matrix" | "calculus" | "trig" | "percent" | "bases" | "count" | "stats";

const MODES: { id: Mode; label: string }[] = [
  { id: "calculate", label: "Calculate" },
  { id: "solve", label: "Solve" },
  { id: "systems", label: "Systems" },
  { id: "graph", label: "Graph" },
  { id: "matrix", label: "Matrix" },
  { id: "calculus", label: "Calculus" },
  { id: "trig", label: "Trig" },
  { id: "percent", label: "Percent" },
  { id: "bases", label: "Bases" },
  { id: "count", label: "Count" },
  { id: "stats", label: "Stats" },
];

export function ZhinaApp() {
  const [mode, setMode] = useState<Mode>("calculate");
  const angle = useZhina((s) => s.angle);
  const setAngle = useZhina((s) => s.setAngle);
  const history = useZhina((s) => s.history);
  const pending = useZhina((s) => s.pending);
  const recall = useZhina((s) => s.recall);
  const clearHistory = useZhina((s) => s.clearHistory);

  useEffect(() => {
    useZhina.getState().hydrate();
  }, []);

  // Register the offline application shell in production. Math calculations
  // themselves use the bundled Math.js library and do not call a remote API.
  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;

    let cancelled = false;
    void navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then(async (registration) => {
        await navigator.serviceWorker.ready;
        if (cancelled) return;
        const urls = performance
          .getEntriesByType("resource")
          .map((entry) => entry.name)
          .filter((name) => {
            try {
              return new URL(name).origin === window.location.origin;
            } catch {
              return false;
            }
          });
        registration.active?.postMessage({ type: "PRECACHE_URLS", urls });
      })
      .catch((error: unknown) => {
        console.warn("Zhina Math offline caching could not be enabled:", error);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (pending) setMode(pending.mode);
  }, [pending]);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-8">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Mark />
          <div className="min-w-0">
            <h1 className="font-display text-2xl leading-none sm:text-3xl">Zhina Math</h1>
            <p className="mt-1 hidden text-sm text-muted sm:block">One screen for each kind of problem.</p>
          </div>
        </div>
        <div className="flex shrink-0 rounded-full border border-line bg-surface p-1" role="group" aria-label="Angle unit">
          <button
            type="button"
            aria-pressed={angle === "deg"}
            onClick={() => setAngle("deg")}
            className={`h-10 rounded-full px-3 text-sm font-medium ${angle === "deg" ? "bg-primary text-surface" : "text-muted"}`}
          >
            Deg
          </button>
          <button
            type="button"
            aria-pressed={angle === "rad"}
            onClick={() => setAngle("rad")}
            className={`h-10 rounded-full px-3 text-sm font-medium ${angle === "rad" ? "bg-primary text-surface" : "text-muted"}`}
          >
            Rad
          </button>
        </div>
      </header>

      <nav className="mt-5 flex flex-wrap gap-2" aria-label="Screens">
        {MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={mode === item.id}
            onClick={() => setMode(item.id)}
            className={`h-10 rounded-full px-3 text-sm font-medium ${mode === item.id ? "bg-primary text-surface" : "bg-surface text-muted"}`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      <div className="mt-4">
        <div hidden={mode !== "calculate"}>
          <CalculatePanel />
        </div>
        <div hidden={mode !== "solve"}>
          <SolvePanel />
        </div>
        <div hidden={mode !== "systems"}>
          <SystemsPanel />
        </div>
        <div hidden={mode !== "graph"}>
          <GraphPanel />
        </div>
        <div hidden={mode !== "matrix"}>
          <MatrixPanel />
        </div>
        <div hidden={mode !== "calculus"}>
          <CalculusPanel />
        </div>
        <div hidden={mode !== "trig"}>
          <TrigPanel />
        </div>
        <div hidden={mode !== "percent"}>
          <PercentPanel />
        </div>
        <div hidden={mode !== "bases"}>
          <BasesPanel />
        </div>
        <div hidden={mode !== "count"}>
          <CountPanel />
        </div>
        <div hidden={mode !== "stats"}>
          <StatsPanel />
        </div>
      </div>

      <HowTo />

      {history.length > 0 ? (
        <section className="mt-6">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-medium text-muted">Kept</h2>
            <button type="button" onClick={clearHistory} className="text-sm text-muted hover:text-ink">
              Clear
            </button>
          </div>
          <ul className="flex flex-col gap-2">
            {history.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => recall(item)}
                  className="flex w-full items-baseline justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-3 text-left"
                >
                  <span className="min-w-0 truncate font-display text-lg">{item.input}</span>
                  <span className="max-w-1/2 shrink-0 truncate text-sm text-muted">{item.output}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}

function Mark() {
  return (
    <svg viewBox="0 0 32 32" className="size-10 shrink-0" aria-hidden="true">
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <path className="fill-surface" d="M6.5 8H25.5V12L14.5 20H25.5V24H6.5V20L17.5 12H6.5Z" />
    </svg>
  );
}
