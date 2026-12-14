import type { MathNode, SymbolNode } from "mathjs";
import { snap } from "./format.ts";
import { math } from "./instance.ts";

export type Poly =
  | { kind: "numeric"; coeffs: number[] }
  | { kind: "symbolic"; coeffs: string[] };

function factorialInt(k: number): number {
  let r = 1;
  for (let i = 2; i <= k; i++) r *= i;
  return r;
}

function subst(expr: string, variable: string, valueExpr: string): string {
  const node = math.parse(expr);
  const next = node.transform((n: MathNode) => {
    if (n.type === "SymbolNode" && (n as SymbolNode).name === variable) return math.parse(valueExpr);
    return n;
  });
  return math.simplify(next).toString();
}

export function asPlainNumber(expr: string): number | null {
  try {
    const node = math.parse(expr);
    let symbolic = false;
    node.traverse((n: MathNode) => {
      if (n.type === "SymbolNode" || n.type === "FunctionNode") symbolic = true;
    });
    if (symbolic) return null;
    const v = node.compile().evaluate() as unknown;
    if (typeof v === "number" && Number.isFinite(v)) return snap(v);
    return null;
  } catch {
    return null;
  }
}

export function isZeroExpr(expr: string): boolean {
  const n = asPlainNumber(expr);
  if (n !== null) return n === 0;
  const compact = expr.replace(/\s/g, "");
  return compact === "0" || compact === "-0" || compact === "+0";
}

function trimNumeric(coeffs: number[]): number[] {
  const out = coeffs.map((c) => snap(c));
  while (out.length > 1 && Math.abs(out[out.length - 1] ?? 0) < 1e-10) out.pop();
  if (out.length === 0) return [0];
  return out;
}

function trimSymbolic(coeffs: string[]): string[] {
  const out = [...coeffs];
  while (out.length > 1 && isZeroExpr(out[out.length - 1] ?? "0")) out.pop();
  if (out.length === 0) return ["0"];
  return out;
}

/** Coefficients of a polynomial in `variable`, lowest degree first. Null if it isn't a polynomial of degree ≤ 10. */
export function getPoly(expr: string, variable: string): Poly | null {
  try {
    let current = expr;
    try {
      if (!/[a-zA-Z]{2,}|sin|cos|tan|log|sqrt|abs|exp/.test(expr) || expr.includes("^") || expr.includes("*")) {
        const rat = math.rationalize(expr).toString();
        if (!rat.includes("function")) current = rat;
      }
    } catch {
      current = expr;
    }
    const coeffs: string[] = [];
    for (let k = 0; k <= 10; k++) {
      const z = subst(current, variable, "0");
      const ck = k <= 1 ? z : math.simplify(`(${z})/${factorialInt(k)}`).toString();
      coeffs.push(ck);
      const d = math.simplify(math.derivative(current, variable)).toString();
      if (isZeroExpr(d)) {
        const trimmed = trimSymbolic(coeffs);
        const nums = trimmed.map((c) => asPlainNumber(c));
        if (nums.every((n) => n !== null)) {
          return { kind: "numeric", coeffs: trimNumeric(nums as number[]) };
        }
        return { kind: "symbolic", coeffs: trimmed };
      }
      current = d;
    }
    return null;
  } catch {
    return null;
  }
}

export function evalPoly(coeffs: number[], x: number): number {
  let f = 0;
  for (let k = coeffs.length - 1; k >= 0; k--) f = f * x + (coeffs[k] ?? 0);
  return f;
}

export function degree(coeffs: { length: number }): number {
  return coeffs.length - 1;
}

type C = { re: number; im: number };

function cadd(a: C, b: C): C {
  return { re: a.re + b.re, im: a.im + b.im };
}
function csub(a: C, b: C): C {
  return { re: a.re - b.re, im: a.im - b.im };
}
function cmul(a: C, b: C): C {
  return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re };
}
function cdiv(a: C, b: C): C {
  const d = b.re * b.re + b.im * b.im || 1e-30;
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
}

function evalPolyC(coeffsLow: number[], z: C): C {
  let acc: C = { re: 0, im: 0 };
  for (let i = coeffsLow.length - 1; i >= 0; i--) {
    acc = cadd(cmul(acc, z), { re: coeffsLow[i] ?? 0, im: 0 });
  }
  return acc;
}

export function complexRoots(coeffsLow: number[]): C[] {
  const n = coeffsLow.length - 1;
  if (n <= 0) return [];
  const lead = coeffsLow[n] || 1;
  const c = coeffsLow.map((v) => v / lead);
  const roots: C[] = [];
  for (let k = 0; k < n; k++) {
    const ang = (2 * Math.PI * k) / n + 0.2;
    roots.push({ re: 0.4 + 0.85 * Math.cos(ang), im: 0.85 * Math.sin(ang) });
  }
  for (let iter = 0; iter < 100; iter++) {
    let max = 0;
    const next = roots.map((r, i) => {
      let denom: C = { re: 1, im: 0 };
      for (let j = 0; j < n; j++) if (j !== i) denom = cmul(denom, csub(r, roots[j]!));
      const delta = cdiv(evalPolyC(c, r), denom);
      max = Math.max(max, Math.hypot(delta.re, delta.im));
      return csub(r, delta);
    });
    for (let i = 0; i < n; i++) roots[i] = next[i]!;
    if (max < 1e-12) break;
  }
  return roots;
}

export function newtonReal(coeffs: number[], x0: number): number {
  let x = x0;
  for (let i = 0; i < 12; i++) {
    let f = 0;
    let d = 0;
    for (let k = coeffs.length - 1; k >= 0; k--) f = f * x + (coeffs[k] ?? 0);
    for (let k = coeffs.length - 1; k >= 1; k--) d = d * x + k * (coeffs[k] ?? 0);
    if (Math.abs(d) < 1e-14) break;
    const next = x - f / d;
    if (!Number.isFinite(next)) break;
    if (Math.abs(next - x) < 1e-12) return snap(next);
    x = next;
  }
  return snap(x);
}

export function syntheticDivide(highToLow: number[], root: number): { quotHigh: number[]; remainder: number } {
  const out: number[] = [];
  let acc = 0;
  for (const c of highToLow) {
    acc = snap(c + acc * root);
    out.push(acc);
  }
  const remainder = out.pop() ?? 0;
  return { quotHigh: out, remainder };
}
