import type { FunctionNode, MathNode, OperatorNode, SymbolNode } from "mathjs";
import { math } from "./instance.ts";

export function symName(n: MathNode): string | null {
  if (n.type !== "SymbolNode") return null;
  return (n as SymbolNode).name;
}

export function fnName(n: MathNode): string | null {
  if (n.type !== "FunctionNode") return null;
  const fn = (n as FunctionNode).fn as MathNode | string;
  if (typeof fn === "string") return fn;
  if (fn && typeof fn === "object" && (fn as MathNode).type === "SymbolNode") {
    return (fn as SymbolNode).name;
  }
  return null;
}

export function opOf(n: MathNode): { op: string; args: MathNode[]; implicit?: boolean } | null {
  if (n.type !== "OperatorNode") return null;
  const o = n as OperatorNode;
  return { op: o.op, args: o.args, implicit: Boolean(o.implicit) };
}

export function unwrap(n: MathNode): MathNode {
  let cur = n;
  while (cur.type === "ParenthesisNode") {
    cur = (cur as MathNode & { content: MathNode }).content;
  }
  return cur;
}

export function dependsOn(n: MathNode, variable: string): boolean {
  let yes = false;
  n.traverse((node) => {
    if (symName(node) === variable) yes = true;
  });
  return yes;
}

export function parseFresh(expr: string): MathNode {
  return math.parse(expr);
}
