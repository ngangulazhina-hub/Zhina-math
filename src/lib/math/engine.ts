import type { ConstantNode, MathNode } from "mathjs";
import { fnName, opOf, symName, unwrap } from "./ast.ts";
import { formatComplex, formatNumberRich, snap } from "./format.ts";
import { math } from "./instance.ts";
import { preprocess } from "./preprocess.ts";
import { prettyNode } from "./pretty.ts";
import type { AngleMode, Step } from "./types.ts";

const CONSTANTS = new Set(["pi", "e", "i", "tau", "phi", "E"]);

export function angleScope(angle: AngleMode): Record<string, (...args: number[]) => number> {
  if (angle === "rad") return {};
  const toDeg = (x: number) => math.unit(x, "rad").toNumber("deg");
  return {
    sin: (x) => math.sin(math.unit(x, "deg")) as number,
    cos: (x) => math.cos(math.unit(x, "deg")) as number,
    tan: (x) => math.tan(math.unit(x, "deg")) as number,
    sec: (x) => 1 / (math.cos(math.unit(x, "deg")) as number),
    csc: (x) => 1 / (math.sin(math.unit(x, "deg")) as number),
    cot: (x) => 1 / (math.tan(math.unit(x, "deg")) as number),
    asin: (x) => toDeg(math.asin(x) as number),
    acos: (x) => toDeg(math.acos(x) as number),
    atan: (x) => toDeg(math.atan(x) as number),
    atan2: (y, x) => toDeg(math.atan2(y, x) as number),
  };
}

export function friendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message.split("\n")[0] : "Couldn't compute that.";
  if (!msg) return "Couldn't compute that.";
  const undef = msg.match(/Undefined symbol ([A-Za-z_][A-Za-z0-9_]*)/);
  if (undef) return `${undef[1]} doesn't have a value yet. Add one below, or use Solve.`;
  if (/Parenthesis|bracket/i.test(msg)) return "Check the parentheses.";
  if (/Value expected|Unexpected end/i.test(msg)) return "That expression looks incomplete.";
  if (/Unexpected type/i.test(msg)) return "That doesn't evaluate to a number.";
  if (msg.length > 180) return "Couldn't read that expression.";
  return msg;
}

export function symbolsIn(expr: string): string[] {
  const node = math.parse(expr);
  const found: string[] = [];
  node.traverse((n: MathNode, _path: string, parent: MathNode) => {
    if (n.type !== "SymbolNode") return;
    if (parent?.type === "FunctionNode" && (parent as MathNode & { fn: MathNode }).fn === n) return;
    const name = symName(n);
    if (!name || CONSTANTS.has(name)) return;
    if (!found.includes(name)) found.push(name);
  });
  return found;
}

export function freeSymbols(raw: string): string[] {
  try {
    return symbolsIn(preprocess(raw));
  } catch {
    return [];
  }
}

export function formatValue(value: unknown): string {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      if (value === Infinity || value === -Infinity) return "undefined (division by zero)";
      return "undefined";
    }
    return formatNumberRich(value);
  }
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "boolean") return value ? "true" : "false";
  if (math.isComplex(value)) {
    const c = value as { re: number; im: number };
    return formatComplex(c.re, c.im);
  }
  if (math.isUnit(value)) return (value as { format: (opts?: object) => string }).toString();
  if (math.isMatrix(value) || Array.isArray(value)) {
    const arr = math.isMatrix(value)
      ? ((value as { toArray: () => unknown }).toArray() as number[][])
      : (value as number[][]);
    if (Array.isArray(arr) && arr.every((row) => typeof row === "number")) {
      return (arr as unknown as number[]).map((n) => formatNumberRich(n)).join(", ");
    }
  }
  try {
    return math.format(value as never, { precision: 12 });
  } catch {
    return String(value);
  }
}

const OP_TITLE: Record<string, string> = {
  "+": "Add",
  "-": "Subtract",
  "*": "Multiply",
  "/": "Divide",
  "^": "Raise to a power",
};

function explainNumeric(node: MathNode, scope: Record<string, unknown>): Step[] {
  const steps: Step[] = [];
  let overflow = false;
  const rec = (n: MathNode): number | null => {
    if (overflow) return null;
    const u = unwrap(n);
    if (u.type === "ConstantNode") {
      const v = (u as ConstantNode).value;
      return typeof v === "number" ? v : null;
    }
    if (u.type === "SymbolNode") {
      const name = symName(u) ?? "";
      if (name === "pi") return Math.PI;
      if (name === "e" || name === "E") return Math.E;
      const bound = scope[name];
      return typeof bound === "number" ? bound : null;
    }
    const op = opOf(u);
    if (op && op.op === "-" && op.args.length === 1) {
      const a = rec(op.args[0]!);
      return a === null ? null : -a;
    }
    if (op && op.op === "!" && op.args.length === 1) {
      const a = rec(op.args[0]!);
      if (a === null || !Number.isInteger(a) || a < 0 || a > 20) return null;
      let r = 1;
      for (let i = 2; i <= a; i++) r *= i;
      steps.push({ title: "Factorial", body: `${formatNumberRich(a)}!`, expr: formatNumberRich(r) });
      return r;
    }
    if (op && op.args.length === 2 && OP_TITLE[op.op]) {
      const left = rec(op.args[0]!);
      const right = rec(op.args[1]!);
      if (left === null || right === null) return null;
      let r = 0;
      if (op.op === "+") r = left + right;
      else if (op.op === "-") r = left - right;
      else if (op.op === "*") r = left * right;
      else if (op.op === "/") r = left / right;
      else if (op.op === "^") r = left ** right;
      if (!Number.isFinite(r)) return null;
      r = snap(r);
      const sym = op.op === "*" ? "×" : op.op === "/" ? "÷" : op.op === "-" ? "−" : op.op;
      const pct = (u as MathNode & { isPercentage?: boolean }).isPercentage;
      steps.push({
        title: pct ? "Percent" : (OP_TITLE[op.op] ?? "Calculate"),
        body: pct ? `${formatNumberRich(left)}% means ${formatNumberRich(left)} ÷ 100` : `${formatNumberRich(left)} ${sym} ${formatNumberRich(right)}`,
        expr: formatNumberRich(r),
      });
      if (steps.length > 16) overflow = true;
      return r;
    }
    const name = fnName(u);
    if (name && u.type === "FunctionNode") {
      const args = (u as MathNode & { args: MathNode[] }).args;
      const vals = args.map((a) => rec(a));
      if (vals.some((v) => v === null)) return null;
      const call = `${name}(${vals.map((v) => `(${v})`).join(",")})`;
      try {
        const r = math.evaluate(call, scope) as unknown;
        if (typeof r !== "number" || !Number.isFinite(r)) return null;
        const shown = name === "log" ? "ln" : name === "log10" ? "log" : name;
        steps.push({
          title: shown,
          body: `${shown}(${vals.map((v) => formatNumberRich(v as number)).join(", ")})`,
          expr: formatNumberRich(snap(r)),
        });
        if (steps.length > 16) overflow = true;
        return snap(r);
      } catch {
        return null;
      }
    }
    return null;
  };
  const result = rec(node);
  if (result === null || overflow) return [];
  return steps;
}

export type EvalResult = {
  text: string;
  value: unknown;
  steps: Step[];
  symbols: string[];
  expr: string;
};

export function evaluateExpr(
  raw: string,
  angle: AngleMode,
  scope: Record<string, unknown> = {},
): EvalResult {
  const expr = preprocess(raw);
  const node = math.parse(expr);
  const fullScope = { ...angleScope(angle), ...scope };
  let value: unknown;
  try {
    value = node.compile().evaluate(fullScope) as unknown;
  } catch (err) {
    throw new Error(friendlyError(err));
  }
  if (typeof value === "function") {
    throw new Error("Finish the function. Try sin(30), or open Solve for sin(x) = 1/2.");
  }
  const steps = explainNumeric(node, fullScope);
  return {
    text: formatValue(value),
    value,
    steps,
    symbols: symbolsIn(expr).filter((s) => !(s in scope)),
    expr: prettyNode(node),
  };
}

export function compilePlot(raw: string, angle: AngleMode): (x: number) => number {
  const expr = preprocess(raw);
  const only = symbolsIn(expr);
  if (only.length > 1) throw new Error("Use a single variable, usually x.");
  const name = only[0] ?? "x";
  const node = math.parse(expr);
  const compiled = node.compile();
  const scope = angleScope(angle);
  return (x: number) => {
    const y = compiled.evaluate({ ...scope, [name]: x }) as unknown;
    if (typeof y === "number") return y;
    if (math.isComplex(y)) {
      const c = y as { re: number; im: number };
      if (Math.abs(c.im) < 1e-8) return c.re;
    }
    return NaN;
  };
}
