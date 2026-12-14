import { create } from "zustand";
import type { AngleMode } from "@/lib/math/types";

const KEY = "zhina-math";

export type HistMode = "calculate" | "solve";

export type HistItem = {
  id: string;
  mode: HistMode;
  input: string;
  output: string;
};

type Pending = { mode: HistMode; input: string; nonce: number };

type Persisted = { angle?: AngleMode; history?: HistItem[] };

type State = {
  angle: AngleMode;
  history: HistItem[];
  pending: Pending | null;
  setAngle: (angle: AngleMode) => void;
  remember: (item: Omit<HistItem, "id">) => void;
  recall: (item: HistItem) => void;
  clearHistory: () => void;
  hydrate: () => void;
};

function persist(angle: AngleMode, history: HistItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ angle, history }));
  } catch {
    /* private mode */
  }
}

export const useZhina = create<State>((set, get) => ({
  angle: "deg",
  history: [],
  pending: null,
  setAngle: (angle) => {
    set({ angle });
    persist(angle, get().history);
  },
  remember: (item) => {
    const history = [
      { ...item, id: `${Date.now()}` },
      ...get().history.filter((h) => !(h.mode === item.mode && h.input === item.input)),
    ].slice(0, 16);
    set({ history });
    persist(get().angle, history);
  },
  recall: (item) => {
    set({ pending: { mode: item.mode, input: item.input, nonce: Date.now() } });
  },
  clearHistory: () => {
    set({ history: [] });
    persist(get().angle, []);
  },
  hydrate: () => {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as Persisted;
      const history = Array.isArray(data.history) ? data.history.slice(0, 16) : [];
      set({
        angle: data.angle === "rad" ? "rad" : "deg",
        history,
      });
    } catch {
      /* ignore broken storage */
    }
  },
}));
