import type { ConstantNode, MathNode } from "mathjs";
import { fnName, opOf, symName, unwrap } from "./ast.ts";
import { formatNumberRich, superscript } from "./format.ts";
import { math } from "./instance.ts";

const PREC: Record<string, number> = {
  "+": 1,
  "-": 1,
  "*": 2,
  "/": 2,
  "^": 3,
  "!": 4,
};

function supToken(text: string): string | null {
  const map: Record<string, string> = {
    "0": "⁰",
    "1": "¹",
    "2": "²",
    "3": "³",
    "4": "⁴",
    "5": "⁵",
    "6": "⁶",
    "7": "⁷",
    "8": "⁸",
    "9": "⁹",
    "-": "⁻",
    "−": "⁻",
    n: "ⁿ",
    x: "ˣ",
    y: "ʸ",
  };
  if (!text || ![...text].every((ch) => map[ch])) return null;
  return [...text].map((ch) => map[ch]).join("");
}

export function prettyNode(node: MathNode): string {
  const n = unwrap(node);
  if (n.type === "ConstantNode") {
    const v = (n as ConstantNode).value;
    if (typeof v === "number") return formatNumberRich(v);
    return String(v);
  }
  if (n.type === "SymbolNode") {
    const name = symName(n) ?? "";
    if (name === "pi") return "π";
    if (name === "tau") return "τ";
    if (name === "phi") return "φ";
    return name;
  }
  if (n.type === "FunctionNode") {
    const name = fnName(n) ?? "f";
    const shown = name === "log" ? "ln" : name === "log10" ? "log" : name;
    const args = ((n as MathNode & { args: MathNode[] }).args ?? []).map((a) => prettyNode(a));
    return `${shown}(${args.join(", ")})`;
  }
  const op = opOf(n);
  if (!op) {
    try {
      return n.toString();
    } catch {
      return "?";
    }
  }
  if (op.op === "!" && op.args.length === 1) {
    return `${wrap(op.args[0], "!", "right")}!`;
  }
  if (op.op === "-" && op.args.length === 1) {
    const inner = unwrap(op.args[0]);
    const innerOp = opOf(inner);
    const body = innerOp && (PREC[innerOp.op] ?? 9) <= 2 ? `(${prettyNode(inner)})` : prettyNode(inner);
    return `−${body}`;
  }
  if ((op.op === "+" || op.op === "-") && op.args.length === 2) {
    return joinAddSub(op.op, op.args);
  }
  if (op.op === "*" && op.args.length >= 2) return joinMul(op.args);
  if (op.op === "/" && op.args.length === 2) {
    const pct = (n as MathNode & { isPercentage?: boolean }).isPercentage;
    if (pct) return `${prettyNode(op.args[0])}%`;
    return `${wrap(op.args[0], "/", "left")} / ${wrap(op.args[1], "/", "right")}`;
  }
  if (op.op === "^" && op.args.length === 2) {
    const exp = prettyNode(op.args[1]);
    const sup = supToken(exp);
    const base = wrap(op.args[0], "^", "left");
    if (sup && exp.length <= 4) return `${base}${sup}`;
    return `${base}^(${exp})`;
  }
  if (op.args.length === 2) {
    return `${prettyNode(op.args[0])} ${op.op} ${prettyNode(op.args[1])}`;
  }
  return n.toString();
}

function joinAddSub(op: string, args: MathNode[]): string {
  const left = prettyNode(args[0]);
  const rightNode = unwrap(args[1]);
  const rightOp = opOf(rightNode);
  const right =
    rightOp && (PREC[rightOp.op] ?? 9) <= 1 ? `(${prettyNode(rightNode)})` : prettyNode(rightNode);
  if (op === "+") {
    if (right.startsWith("−")) return `${left} − ${right.slice(1)}`;
    return `${left} + ${right}`;
  }
  if (right.startsWith("−")) return `${left} + ${right.slice(1)}`;
  return `${left} − ${right}`;
}

function prettyMulOperand(n: MathNode): string {
  const u = unwrap(n);
  const op = opOf(u);
  if (!op) return prettyNode(u);
  if (op.op === "+" || op.op === "-" || op.op === "/") return `(${prettyNode(u)})`;
  if (op.op === "^") return prettyNode(u);
  return prettyNode(u);
}

function joinMul(args: MathNode[]): string {
  let s = "";
  args.forEach((a, i) => {
    let part = prettyMulOperand(a);
    if (part.startsWith("−")) part = `(${part})`;
    if (i === 0) {
      s = part;
      return;
    }
    const prev = unwrap(args[i - 1]);
    const cur = unwrap(a);
    const prevNum = prev.type === "ConstantNode";
    const curNum = cur.type === "ConstantNode";
    const curFn = cur.type === "FunctionNode";
    const curSym = cur.type === "SymbolNode";
    const curParen = a.type === "ParenthesisNode" || part.startsWith("(");
    if (prevNum && (curSym || curFn || curParen)) {
      s += part;
      return;
    }
    if ((prev.type === "SymbolNode" || prev.type === "ParenthesisNode") && curSym && part.length === 1) {
      s += part;
      return;
    }
    if (curParen && !curNum) {
      s += part;
      return;
    }
    s += `·${part}`;
  });
  return s;
}

function wrap(node: MathNode, parentOp: string, side: "left" | "right"): string {
  const u = unwrap(node);
  const op = opOf(u);
  if (!op || op.args.length === 1) {
    if (op?.op === "-" && (parentOp === "^" || parentOp === "*" || parentOp === "/")) {
      return `(${prettyNode(u)})`;
    }
    return prettyNode(node);
  }
  const cp = PREC[op.op] ?? 0;
  const pp = PREC[parentOp] ?? 0;
  if (cp < pp) return `(${prettyNode(u)})`;
  if (side === "right" && cp === pp) {
    const sameLoose = (parentOp === "+" && op.op === "+") || (parentOp === "*" && op.op === "*");
    const rightAssocPow = parentOp === "^" && op.op === "^";
    if (!sameLoose && !rightAssocPow) return `(${prettyNode(u)})`;
  }
  if (side === "left" && parentOp === "^" && op.op === "^") return `(${prettyNode(u)})`;
  return prettyNode(u);
}

export function pretty(expr: string): string {
  try {
    return prettyNode(math.parse(expr));
  } catch {
    return expr;
  }
}

export function polyToString(coeffs: number[], variable: string): string {
  const parts: string[] = [];
  for (let k = coeffs.length - 1; k >= 0; k--) {
    const a = coeffs[k] ?? 0;
    if (Math.abs(a) < 1e-10) continue;
    const neg = a < 0;
    const mag = Math.abs(a);
    let body: string;
    if (k === 0) body = formatNumberRich(mag);
    else {
      const coef = Math.abs(mag - 1) < 1e-10 ? "" : formatNumberRich(mag);
      const pow = k === 1 ? variable : `${variable}${superscript(k)}`;
      body = `${coef}${pow}`;
    }
    if (parts.length === 0) parts.push(neg ? `−${body}` : body);
    else parts.push(neg ? `− ${body}` : `+ ${body}`);
  }
  return parts.join(" ") || "0";
}

export function symbolicPolyToString(coeffs: string[], variable: string): string {
  const parts: string[] = [];
  for (let k = coeffs.length - 1; k >= 0; k--) {
    const raw = coeffs[k] ?? "0";
    if (raw.replace(/\s/g, "") === "0") continue;
    let body = pretty(raw);
    const bare = k === 0;
    if (!bare) {
      const needsParen = /[+−]/.test(body) || body.startsWith("−");
      const coef = body === "1" ? "" : body === "−1" ? "−" : needsParen ? `(${body})` : body;
      const pow = k === 1 ? variable : `${variable}${superscript(k)}`;
      body = `${coef}${pow}`;
      if (parts.length === 0) {
        parts.push(body);
        continue;
      }
      if (body.startsWith("−")) parts.push(`− ${body.slice(1)}`);
      else parts.push(`+ ${body}`);
      continue;
    }
    if (parts.length === 0) parts.push(body);
    else if (body.startsWith("−")) parts.push(`− ${body.slice(1)}`);
    else parts.push(`+ ${body}`);
  }
  return parts.join(" ") || "0";
}
