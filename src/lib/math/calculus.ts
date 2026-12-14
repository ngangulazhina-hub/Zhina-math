import type { MathNode } from "mathjs";
import { fnName, opOf, unwrap } from "./ast.ts";
import { formatNumberRich, snap, superscript } from "./format.ts";
import { math } from "./instance.ts";
import { evalPoly, getPoly } from "./poly.ts";
import { preprocess } from "./preprocess.ts";
import { polyToString, pretty, prettyNode } from "./pretty.ts";
import { fail, ok, type Outcome, type Step } from "./types.ts";

function termList(node: MathNode): { sign: 1 | -1; node: MathNode }[] {
  const u = unwrap(node);
  const op = opOf(u);
  if (op?.op === "+" ) {
    return op.args.flatMap((a) => termList(a));
  }
  if (op?.op === "-" && op.args.length === 2) {
    const right = termList(op.args[1]!).map((t) => ({ sign: (t.sign === 1 ? -1 : 1) as 1 | -1, node: t.node }));
    return [...termList(op.args[0]!), ...right];
  }
  if (op?.op === "-" && op.args.length === 1) {
    return termList(op.args[0]!).map((t) => ({ sign: (t.sign === 1 ? -1 : 1) as 1 | -1, node: t.node }));
  }
  return [{ sign: 1, node: u }];
}

export function differentiate(raw: string, variable: string): Outcome {
  const v = variable.trim() || "x";
  let expr: string;
  try {
    expr = preprocess(raw);
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Couldn't read that.");
  }
  let node: MathNode;
  try {
    node = math.parse(expr);
  } catch (err) {
    return fail(err instanceof Error ? err.message.split("\n")[0]! : "Couldn't read that.");
  }
  const poly = getPoly(expr, v);
  if (poly?.kind === "numeric") {
    return diffPolynomial(poly.coeffs, v, expr);
  }
  const steps: Step[] = [{ title: "Expression", body: `Differentiate with respect to ${v}.`, expr: pretty(expr) }];
  const parts = termList(node);
  if (parts.length > 1) {
    const bits: string[] = [];
    for (const part of parts) {
      try {
        const d = math.simplify(math.derivative(part.node, v)).toString();
        const shown = part.sign < 0 ? `−(${pretty(d)})` : pretty(d);
        steps.push({
          title: "Differentiate one term",
          body: `The derivative of ${prettyNode(part.node)} is ${pretty(d)}.`,
          expr: shown,
        });
        bits.push(shown);
      } catch {
        return fail("Couldn't differentiate that term.");
      }
    }
    let total = "0";
    try {
      total = math.simplify(math.derivative(node, v)).toString();
    } catch {
      total = bits.join(" + ");
    }
    steps.push({ title: "Add the pieces", body: "Sum the derivatives. A minus in front of a term stays a minus.", expr: pretty(total) });
    const note = /sin|cos|tan/.test(expr) ? "Trig derivatives use radians, which is the calculus convention." : undefined;
    return ok(pretty(total), steps, [pretty(total)], note);
  }
  let deriv: string;
  try {
    deriv = math.simplify(math.derivative(node, v)).toString();
  } catch {
    return fail("Couldn't differentiate that. Try a combination of powers, sin, cos, exp, or ln.");
  }
  steps.push({
    title: "Apply the rules",
    body: ruleBlurb(node),
    expr: pretty(deriv),
  });
  const note = /sin|cos|tan/.test(expr) ? "Trig derivatives use radians, which is the calculus convention." : undefined;
  return ok(pretty(deriv), steps, [pretty(deriv)], note);
}

function ruleBlurb(node: MathNode): string {
  const u = unwrap(node);
  const name = fnName(u);
  if (name === "sin" || name === "cos" || name === "tan" || name === "exp" || name === "log" || name === "sqrt") {
    return "Use the chain rule: derivative of the outer function, evaluated at the inside, times the derivative of the inside.";
  }
  const op = opOf(u);
  if (op?.op === "*") return "Use the product rule: (uv)' = u'v + uv'.";
  if (op?.op === "/") return "Use the quotient rule: (u/v)' = (u'v − uv') / v².";
  if (op?.op === "^") return "Use the power rule, and the chain rule if the base is not just the variable.";
  return "Differentiate using the power, product, quotient, and chain rules, then simplify.";
}

function diffPolynomial(coeffs: number[], v: string, expr: string): Outcome {
  const steps: Step[] = [
    { title: "Polynomial", body: "Differentiate term by term with the power rule.", expr: pretty(expr) },
  ];
  const out: number[] = [];
  for (let k = 1; k < coeffs.length; k++) {
    const a = coeffs[k] ?? 0;
    if (Math.abs(a) < 1e-12) continue;
    const next = snap(a * k);
    out[k - 1] = (out[k - 1] ?? 0) + next;
    const from = Math.abs(a - 1) < 1e-10 ? `${v}${k === 1 ? "" : superscript(k)}` : `${formatNumberRich(a)}${v}${k === 1 ? "" : superscript(k)}`;
    const to = k - 1 === 0 ? formatNumberRich(next) : `${Math.abs(next - 1) < 1e-10 ? "" : formatNumberRich(next)}${v}${k - 1 === 1 ? "" : superscript(k - 1)}`;
    steps.push({
      title: "Power rule",
      body: `The derivative of a·${v}^n is a·n·${v}^(n−1).`,
      expr: `${from}  →  ${to}`,
    });
  }
  if (out.length === 0) out.push(0);
  const text = polyToString(out, v);
  steps.push({ title: "Derivative", body: "Add those terms.", expr: text });
  return ok(text, steps, [text]);
}

export function integrate(raw: string, variable: string, lower?: string, upper?: string): Outcome {
  const v = variable.trim() || "x";
  let expr: string;
  try {
    expr = preprocess(raw);
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Couldn't read that.");
  }
  const poly = getPoly(expr, v);
  const a = lower?.trim() ? parseBound(lower, v) : null;
  const b = upper?.trim() ? parseBound(upper, v) : null;
  if ((lower?.trim() && a === null) || (upper?.trim() && b === null)) {
    return fail("Bounds need to be numbers, or expressions like pi/2.");
  }
  if (poly?.kind === "numeric") {
    return integratePoly(poly.coeffs, v, expr, a, b);
  }
  if (a === null || b === null) {
    return fail("Zhina can write the exact integral of a polynomial. For other functions, give a lower and upper bound and it will estimate the area.");
  }
  return simpson(expr, v, a, b);
}

function parseBound(raw: string, variable: string): number | null {
  try {
    const expr = preprocess(raw);
    if (expr.includes(variable)) return null;
    const v = math.evaluate(expr) as unknown;
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

function integratePoly(coeffs: number[], v: string, expr: string, a: number | null, b: number | null): Outcome {
  const steps: Step[] = [
    { title: "Integrand", body: "Integrate term by term. The power rule runs backwards.", expr: pretty(expr) },
  ];
  const anti: number[] = [0];
  for (let k = 0; k < coeffs.length; k++) {
    const coef = coeffs[k] ?? 0;
    if (Math.abs(coef) < 1e-12) continue;
    const next = snap(coef / (k + 1));
    anti[k + 1] = next;
    steps.push({
      title: "Antiderivative of one term",
      body: `∫ a·${v}^${k} d${v} = a/(${k + 1})·${v}^${k + 1}.`,
      expr: `${formatNumberRich(coef)}${k === 0 ? "" : `${v}${superscript(k)}`}  →  ${formatNumberRich(next)}${v}${superscript(k + 1)}`,
    });
  }
  const text = `${polyToString(anti, v)} + C`;
  steps.push({ title: "Indefinite integral", body: "Don't forget the constant of integration.", expr: text });
  if (a === null || b === null) return ok(text, steps, [text]);
  const Fa = evalPoly(anti, a);
  const Fb = evalPoly(anti, b);
  const area = snap(Fb - Fa);
  steps.push({
    title: "Evaluate the bounds",
    body: "A definite integral is F(upper) − F(lower). The +C cancels.",
    expr: `F(${formatNumberRich(b)}) − F(${formatNumberRich(a)}) = ${formatNumberRich(Fb)} − ${formatNumberRich(Fa)} = ${formatNumberRich(area)}`,
  });
  return ok(formatNumberRich(area), steps, [formatNumberRich(area)], `Antiderivative: ${text}`);
}

function simpson(expr: string, v: string, a: number, b: number): Outcome {
  if (a === b) return ok("0", [{ title: "Same bounds", body: "The interval has no width.", expr: "0" }], ["0"]);
  const compiled = math.parse(expr).compile();
  const f = (x: number) => {
    const y = compiled.evaluate({ [v]: x }) as unknown;
    return typeof y === "number" ? y : NaN;
  };
  const n = 400;
  const h = (b - a) / n;
  let s = f(a) + f(b);
  let bad = !Number.isFinite(s);
  for (let i = 1; i < n; i++) {
    const y = f(a + i * h);
    if (!Number.isFinite(y)) bad = true;
    s += (i % 2 === 0 ? 2 : 4) * y;
  }
  const area = snap((s * h) / 3);
  if (bad || !Number.isFinite(area)) {
    return fail("The function isn't finite on that whole interval, so the area isn't defined there.");
  }
  return ok(`≈ ${formatNumberRich(area)}`, [
    {
      title: "Simpson's rule",
      body: `No short polynomial antiderivative was found, so this estimates ∫ from ${formatNumberRich(a)} to ${formatNumberRich(b)} with 400 slices. Weights are 1, 4, 2, 4, …, 1, then multiply by the slice width over 3.`,
      expr: `≈ ${formatNumberRich(area)}`,
    },
  ], [`≈ ${formatNumberRich(area)}`], "This is a numerical estimate.");
}
