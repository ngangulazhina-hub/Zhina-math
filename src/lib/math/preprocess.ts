const FUNCTIONS = [
  "asin",
  "acos",
  "atan",
  "atan2",
  "asinh",
  "acosh",
  "atanh",
  "sinh",
  "cosh",
  "tanh",
  "asec",
  "acsc",
  "acot",
  "sin",
  "cos",
  "tan",
  "sec",
  "csc",
  "cot",
  "sqrt",
  "cbrt",
  "log10",
  "log2",
  "log",
  "ln",
  "exp",
  "abs",
  "gcd",
  "lcm",
  "nthRoot",
  "round",
  "floor",
  "ceil",
  "sign",
  "gamma",
  "factorial",
  "combinations",
  "permutations",
  "mod",
];

const FN_SET = new Set(FUNCTIONS);

type Tok = { k: "num" | "id" | "op" | "lp" | "rp" | "comma"; v: string };

function isFn(name: string): boolean {
  return FN_SET.has(name);
}

function canonicalize(id: string): string {
  const lower = id.toLowerCase();
  if (lower === "ln") return "log";
  if (lower === "log") return "log10";
  if (lower === "log10") return "log10";
  if (lower === "pi") return "pi";
  if (lower === "tau") return "tau";
  if (lower === "phi") return "phi";
  if (FN_SET.has(lower)) return lower;
  return id;
}

function splitId(id: string): string[] | null {
  if (isFn(id) || id === "pi" || id === "tau" || id === "phi" || id === "e" || id === "i" || id === "Ans") {
    return null;
  }
  if (/^[xyz]+$/.test(id) && id.length > 1) return id.split("");
  return null;
}

function tokenize(s: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i] ?? "";
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      let j = i + 1;
      while (j < s.length && /[0-9.]/.test(s[j] ?? "")) j++;
      const e = s[j];
      if (e === "e" || e === "E") {
        let k = j + 1;
        if (s[k] === "+" || s[k] === "-") k++;
        if (/[0-9]/.test(s[k] ?? "")) {
          while (k < s.length && /[0-9]/.test(s[k] ?? "")) k++;
          j = k;
        }
      }
      out.push({ k: "num", v: s.slice(i, j) });
      i = j;
      continue;
    }
    if (/[a-zA-Z_]/.test(c)) {
      let j = i + 1;
      while (j < s.length && /[a-zA-Z0-9_]/.test(s[j] ?? "")) j++;
      out.push({ k: "id", v: s.slice(i, j) });
      i = j;
      continue;
    }
    if (c === "(") {
      out.push({ k: "lp", v: "(" });
      i++;
      continue;
    }
    if (c === ")") {
      out.push({ k: "rp", v: ")" });
      i++;
      continue;
    }
    if (c === ",") {
      out.push({ k: "comma", v: "," });
      i++;
      continue;
    }
    const two = s.slice(i, i + 2);
    if (two === "<=" || two === ">=" || two === "==" || two === "!=") {
      out.push({ k: "op", v: two });
      i += 2;
      continue;
    }
    if (two === "**") {
      out.push({ k: "op", v: "^" });
      i += 2;
      continue;
    }
    if ("+-*/^=<>!%".includes(c)) {
      out.push({ k: "op", v: c });
      i++;
      continue;
    }
    throw new Error(`I don't recognize “${c}”.`);
  }
  return out;
}

function expandIds(toks: Tok[]): Tok[] {
  const out: Tok[] = [];
  for (const t of toks) {
    if (t.k !== "id") {
      out.push(t);
      continue;
    }
    const canon = canonicalize(t.v);
    const parts = splitId(canon);
    if (!parts) {
      out.push({ k: "id", v: canon });
      continue;
    }
    parts.forEach((p, idx) => {
      if (idx) out.push({ k: "op", v: "*" });
      out.push({ k: "id", v: p });
    });
  }
  return out;
}

function takeGroup(toks: Tok[], start: number): { toks: Tok[]; next: number } | null {
  if (toks[start]?.k !== "lp") return null;
  let depth = 0;
  for (let i = start; i < toks.length; i++) {
    if (toks[i]?.k === "lp") depth++;
    else if (toks[i]?.k === "rp") {
      depth--;
      if (depth === 0) return { toks: toks.slice(start, i + 1), next: i + 1 };
    }
  }
  return null;
}

function readPrimary(toks: Tok[], start: number): { toks: Tok[]; next: number } | null {
  const taken: Tok[] = [];
  let i = start;
  const takeAtom = (): boolean => {
    if (i >= toks.length) return false;
    const t = toks[i];
    if (!t) return false;
    if (t.k === "op" && (t.v === "+" || t.v === "-") && taken.length === 0) {
      taken.push(t);
      i++;
      return takeAtom();
    }
    if (t.k === "num" || t.k === "id") {
      taken.push(t);
      i++;
      if (t.k === "id" && isFn(t.v) && toks[i]?.k === "lp") {
        const g = takeGroup(toks, i);
        if (!g) return false;
        taken.push(...g.toks);
        i = g.next;
      }
      while (toks[i]?.k === "op" && (toks[i]?.v === "!" || toks[i]?.v === "%")) {
        taken.push(toks[i]!);
        i++;
      }
      if (toks[i]?.k === "op" && toks[i]?.v === "^") {
        taken.push(toks[i]!);
        i++;
        if (!takeAtom()) return false;
      }
      return true;
    }
    if (t.k === "lp") {
      const g = takeGroup(toks, i);
      if (!g) return false;
      taken.push(...g.toks);
      i = g.next;
      if (toks[i]?.k === "op" && toks[i]?.v === "^") {
        taken.push(toks[i]!);
        i++;
        if (!takeAtom()) return false;
      }
      return true;
    }
    return false;
  };
  if (!takeAtom()) return null;
  while (i < toks.length) {
    const n = toks[i];
    if (!n) break;
    if (n.k === "op" && (n.v === "*" || n.v === "/")) {
      taken.push(n);
      i++;
      if (!takeAtom()) return null;
      continue;
    }
    if (n.k === "num" || n.k === "id" || n.k === "lp") {
      if (!takeAtom()) break;
      continue;
    }
    break;
  }
  return { toks: taken, next: i };
}

function startsBareArg(t: Tok | undefined): boolean {
  if (!t || t.k === "lp") return false;
  if (t.k === "num" || t.k === "id") return true;
  return t.k === "op" && (t.v === "+" || t.v === "-");
}

function wrapBareFunctions(toks: Tok[]): Tok[] {
  const out: Tok[] = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (!t) continue;
    const next = toks[i + 1];
    if (t.k === "id" && isFn(t.v) && startsBareArg(next)) {
      const primary = readPrimary(toks, i + 1);
      if (primary && primary.toks.length > 0) {
        out.push(t, { k: "lp", v: "(" }, ...primary.toks, { k: "rp", v: ")" });
        i = primary.next - 1;
        continue;
      }
    }
    out.push(t);
  }
  return out;
}

function isValueEnd(t: Tok): boolean {
  if (t.k === "num" || t.k === "rp") return true;
  if (t.k === "id" && !isFn(t.v)) return true;
  if (t.k === "op" && (t.v === "!" || t.v === "%")) return true;
  return false;
}

function isValueStart(t: Tok): boolean {
  return t.k === "num" || t.k === "id" || t.k === "lp";
}

function insertStars(toks: Tok[]): Tok[] {
  const out: Tok[] = [];
  for (const t of toks) {
    const prev = out[out.length - 1];
    if (prev && isValueEnd(prev) && isValueStart(t)) out.push({ k: "op", v: "*" });
    out.push(t);
  }
  return out;
}

const SUPER: Record<string, string> = {
  "⁰": "0",
  "¹": "1",
  "²": "2",
  "³": "3",
  "⁴": "4",
  "⁵": "5",
  "⁶": "6",
  "⁷": "7",
  "⁸": "8",
  "⁹": "9",
  "⁻": "-",
  "⁺": "+",
};

function replaceSuperscripts(s: string): string {
  return s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g, (m) => {
    const digits = [...m].map((c) => SUPER[c] ?? "").join("");
    return `^(${digits})`;
  });
}

function barsToAbs(s: string): string {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== "|") {
      out += s[i];
      continue;
    }
    let depth = 0;
    let found = -1;
    for (let j = i + 1; j < s.length; j++) {
      const ch = s[j];
      if (ch === "(") depth++;
      else if (ch === ")") depth = Math.max(0, depth - 1);
      else if (ch === "|" && depth === 0) {
        found = j;
        break;
      }
    }
    if (found < 0) {
      out += "|";
      continue;
    }
    const inner = s.slice(i + 1, found);
    if (!inner.trim()) {
      out += "|";
      continue;
    }
    out += `abs(${inner})`;
    i = found;
  }
  return out;
}

export function preprocess(raw: string): string {
  let s = raw.trim();
  if (!s) throw new Error("Enter an expression.");
  if (s.length > 500) throw new Error("That expression is too long.");
  if (/\b(import|createUnit|compile|parse|evaluate|simplify|derivative|reviver)\b/i.test(s)) {
    throw new Error("That function isn't available.");
  }
  s = s.replace(/π/g, "pi").replace(/Π/g, "pi");
  s = s.replace(/[×·∙]/g, "*").replace(/÷/g, "/").replace(/[−–—]/g, "-");
  s = s.replace(/√\s*\(/g, "sqrt(");
  s = s.replace(/√\s*/g, "sqrt ");
  s = replaceSuperscripts(s);
  s = barsToAbs(s);
  const toks = insertStars(wrapBareFunctions(expandIds(tokenize(s))));
  return toks.map((t) => t.v).join("");
}

export type Relation = { left: string; op: string; right: string };

export function splitRelation(input: string): Relation | null {
  let depth = 0;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (c === "(") depth++;
    else if (c === ")") depth = Math.max(0, depth - 1);
    else if (depth === 0) {
      const two = input.slice(i, i + 2);
      if (two === "<=" || two === ">=" || two === "==" || two === "!=") {
        return { left: input.slice(0, i).trim(), op: two, right: input.slice(i + 2).trim() };
      }
      if (c === "=" || c === "<" || c === ">") {
        return { left: input.slice(0, i).trim(), op: c, right: input.slice(i + 1).trim() };
      }
    }
  }
  return null;
}

export function splitPieces(input: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (c === "(") depth++;
    else if (c === ")") depth = Math.max(0, depth - 1);
    else if (depth === 0 && (c === ";" || c === "\n")) {
      const piece = input.slice(start, i).trim();
      if (piece) parts.push(piece);
      start = i + 1;
    }
  }
  const last = input.slice(start).trim();
  if (last) parts.push(last);
  return parts;
}
