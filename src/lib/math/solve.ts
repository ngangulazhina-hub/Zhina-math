import type { MathNode } from "mathjs";
import { dependsOn, fnName, opOf, unwrap } from "./ast.ts";
import { angleScope, formatValue, symbolsIn } from "./engine.ts";
import { formatNumberRich, nearFraction, snap } from "./format.ts";
import { math } from "./instance.ts";
import {
  complexRoots,
  degree,
  evalPoly,
  getPoly,
  isZeroExpr,
  newtonReal,
  syntheticDivide,
  type Poly,
} from "./poly.ts";
import { preprocess, splitPieces, splitRelation, type Relation } from "./preprocess.ts";
import { polyToString, pretty, symbolicPolyToString } from "./pretty.ts";
import { fail, ok, type AngleMode, type Outcome, type Step } from "./types.ts";

function asInt(n: number): number | null {
  if (!Number.isFinite(n)) return null;
  const r = Math.round(n);
  if (Math.abs(n - r) < 1e-8 && Math.abs(r) <= 1_000_000) return r;
  return null;
}

function divisors(n: number): number[] {
  const a = Math.abs(n);
  const out: number[] = [];
  for (let i = 1; i * i <= a; i++) {
    if (a % i === 0) {
      out.push(i);
      if (i * i !== a) out.push(a / i);
    }
  }
  return out.sort((p, q) => p - q);
}

function fmtCoef(a: number, v: string): string {
  if (Math.abs(a - 1) < 1e-10) return v;
  if (Math.abs(a + 1) < 1e-10) return `−${v}`;
  return `${formatNumberRich(a)}${v}`;
}

function pickVariable(symbols: string[], requested?: string): string {
  if (requested && symbols.includes(requested)) return requested;
  if (symbols.includes("x")) return "x";
  return symbols[0] ?? requested ?? "x";
}

function satisfies(zero: string, v: string, x: number, angle: AngleMode): boolean {
  try {
    const y = math.evaluate(zero, { ...angleScope(angle), [v]: x }) as unknown;
    if (typeof y === "number") return Number.isFinite(y) && Math.abs(y) < 1e-6;
    if (math.isComplex(y)) {
      const c = y as { re: number; im: number };
      return Math.abs(c.re) < 1e-6 && Math.abs(c.im) < 1e-6;
    }
    return false;
  } catch {
    return false;
  }
}

export function solveProblem(raw: string, angle: AngleMode, variable?: string): Outcome {
  try {
    const text = raw.trim();
    if (!text) return fail("Enter an equation or an expression.");
    const parts = splitPieces(text);
    if (parts.length > 1) return solveSystem(parts);
    return solveOne(parts[0] ?? text, angle, variable);
  } catch (err) {
    const msg = err instanceof Error ? err.message.split("\n")[0] : "Couldn't solve that.";
    return fail(msg || "Couldn't solve that.");
  }
}

function solveOne(piece: string, angle: AngleMode, variable?: string): Outcome {
  const rel = splitRelation(piece);
  if (!rel) return simplifyExpression(piece, angle);
  if (!rel.left || !rel.right) return fail("That equation is missing one side.");
  if (rel.op === "!=") return fail("Use Solve for equations. This one is an inequality of a different kind.");
  if (rel.op === "<" || rel.op === ">" || rel.op === "<=" || rel.op === ">=") {
    return solveInequality(rel, angle, variable);
  }
  return solveEquation(rel, angle, variable);
}

function makeZero(left: string, right: string): string {
  return `(${preprocess(left)})-(${preprocess(right)})`;
}

function solveEquation(rel: Relation, angle: AngleMode, variable?: string): Outcome {
  const zero = makeZero(rel.left, rel.right);
  const intro: Step[] = [
    {
      title: "Start with the equation",
      body: angle === "deg" ? "Angles in sine, cosine, and tangent are in degrees." : "Angles in sine, cosine, and tangent are in radians.",
      expr: `${pretty(preprocess(rel.left))} = ${pretty(preprocess(rel.right))}`,
    },
  ];
  return solveZero(zero, angle, variable, intro, 0) ?? fail("Couldn't solve that equation.");
}

function solveZero(
  zero: string,
  angle: AngleMode,
  variable: string | undefined,
  intro: Step[],
  depth: number,
): Outcome | null {
  const symbols = symbolsIn(zero).filter((s) => s !== "__t");
  const v = pickVariable(symbols, variable);
  const poly = symbols.includes(v) || symbols.length === 0 ? getPoly(zero, v) : null;
  if (poly?.kind === "numeric") {
    return solveNumericPoly(poly.coeffs, v, intro, angle, zero);
  }
  if (poly?.kind === "symbolic") {
    const sym = solveSymbolic(poly, v, intro);
    if (sym) return sym;
  }
  if (depth < 3) {
    const special = trySpecial(zero, v, angle, intro, depth);
    if (special) return special;
  }
  if (symbols.length === 0) {
    const n = evalConst(zero);
    if (n !== null && Math.abs(n) < 1e-8) {
      return ok("True for every number", [...intro, { title: "Both sides match", body: "This simplifies to 0 = 0." }], ["infinitely many solutions"]);
    }
    return ok("No solution", [...intro, { title: "The sides are different numbers", body: "Nothing you plug in can change a constant gap." }], ["no solution"]);
  }
  if (symbols.length === 1) {
    return solveNumerically(zero, symbols[0]!, angle, intro);
  }
  if (!symbols.includes(v)) {
    return fail(`That equation doesn't use ${v}.`);
  }
  return fail(`This still depends on ${symbols.join(" and ")}. Enter a linear system separated by semicolons, or use one variable.`);
}

function evalConst(expr: string): number | null {
  try {
    const v = math.evaluate(expr) as unknown;
    return typeof v === "number" && Number.isFinite(v) ? snap(v) : null;
  } catch {
    return null;
  }
}

function solveNumericPoly(
  coeffsIn: number[],
  v: string,
  intro: Step[],
  angle: AngleMode,
  zero: string | null,
): Outcome {
  const coeffs = coeffsIn.map((c) => snap(c));
  while (coeffs.length > 1 && Math.abs(coeffs[coeffs.length - 1] ?? 0) < 1e-10) coeffs.pop();
  const steps: Step[] = [
    ...intro,
    {
      title: "Standard form",
      body: `Move every term to one side and collect powers of ${v}.`,
      expr: `${polyToString(coeffs, v)} = 0`,
    },
  ];
  const deg = degree(coeffs);
  if (deg <= 0) {
    if (Math.abs(coeffs[0] ?? 0) < 1e-8) {
      return ok(`True for every ${v}`, [...steps, { title: "Identity", body: "The equation simplifies to 0 = 0, so every number works." }], [`every real ${v}`]);
    }
    return ok("No solution", [...steps, { title: "Contradiction", body: `This says ${formatNumberRich(coeffs[0] ?? 0)} = 0, which is never true.` }], ["no solution"]);
  }
  if (deg === 1) return finishLinear(coeffs[1] ?? 0, coeffs[0] ?? 0, v, steps, zero, angle);

  const roots: Root[] = [];
  let rest = coeffs.slice();
  const integerish =
    rest.every((c) => asInt(c) !== null) &&
    Math.abs(rest[0] ?? 0) <= 200 &&
    Math.abs(rest[rest.length - 1] ?? 1) <= 40;
  if (integerish) rest = pullRational(rest, v, steps, roots);

  if (degree(rest) === 2) {
    const quad = solveQuadraticNumeric(rest[2] ?? 0, rest[1] ?? 0, rest[0] ?? 0, v);
    steps.push(...quad.steps);
    for (const r of quad.roots) pushRoot(roots, r);
  } else if (degree(rest) === 1) {
    const a = rest[1] ?? 0;
    const b = rest[0] ?? 0;
    const x = -b / a;
    steps.push({
      title: "Remaining linear factor",
      body: "Set the quotient equal to zero.",
      expr: `${polyToString(rest, v)} = 0`,
    });
    pushRoot(roots, { value: snap(x), exact: formatNumberRich(x), complex: null });
  } else if (degree(rest) > 2) {
    steps.push({
      title: "Approximate the rest",
      body: "No more small rational roots. The remaining roots are numerical.",
      expr: `${polyToString(rest, v)} = 0`,
    });
    for (const r of rootsFromComplex(rest)) pushRoot(roots, r);
  }

  const accepted: Root[] = [];
  for (const r of roots) {
    if (r.complex) {
      accepted.push(r);
      continue;
    }
    if (zero && !satisfies(zero, v, r.value, angle)) {
      steps.push({
        title: "Reject an extra root",
        body: `${v} = ${r.exact} showed up while rearranging, but it does not fit the original equation.`,
        expr: `${v} ≠ ${r.exact}`,
      });
      continue;
    }
    accepted.push(r);
    if (zero) {
      steps.push({
        title: "Check",
        body: `Substituting ${v} = ${r.exact} makes the two sides agree.`,
        expr: `${v} = ${r.exact}`,
      });
    }
  }
  if (accepted.length === 0) {
    return ok("No real solution", steps, ["no real solution"]);
  }
  const answers = accepted.map((r) => `${v} = ${r.complex ?? r.exact}${r.mult > 1 ? ` (multiplicity ${r.mult})` : ""}`);
  return ok(answers.join("   or   "), steps, answers);
}

type Root = { value: number; exact: string; complex: string | null; mult: number };

function pushRoot(roots: Root[], r: Omit<Root, "mult"> & { mult?: number }) {
  const mult = r.mult ?? 1;
  if (r.complex) {
    const hit = roots.find((e) => e.complex === r.complex);
    if (hit) hit.mult += mult;
    else roots.push({ value: r.value, exact: r.exact, complex: r.complex, mult });
    return;
  }
  const hit = roots.find((e) => !e.complex && Math.abs(e.value - r.value) < 1e-6);
  if (hit) hit.mult += mult;
  else roots.push({ value: r.value, exact: r.exact, complex: null, mult });
}

function finishLinear(
  a: number,
  b: number,
  v: string,
  steps: Step[],
  zero: string | null,
  angle: AngleMode,
): Outcome {
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) < 1e-8) return ok(`True for every ${v}`, steps, [`every real ${v}`]);
    return ok("No solution", steps, ["no solution"]);
  }
  if (Math.abs(b) >= 1e-12) {
    steps.push({
      title: "Move the constant",
      body: `Add ${formatNumberRich(-b)} to both sides so the constant leaves the ${v} term.`,
      expr: `${fmtCoef(a, v)} = ${formatNumberRich(-b)}`,
    });
  }
  const x = snap(-b / a);
  if (Math.abs(Math.abs(a) - 1) >= 1e-10) {
    steps.push({
      title: "Divide",
      body:
        a < 0
          ? `Divide both sides by ${formatNumberRich(a)}.`
          : `Divide both sides by ${formatNumberRich(a)}.`,
      expr: `${v} = ${formatNumberRich(x)}`,
    });
  } else if (a < 0) {
    steps.push({
      title: "Multiply by −1",
      body: `The coefficient of ${v} is −1, so multiply both sides by −1.`,
      expr: `${v} = ${formatNumberRich(x)}`,
    });
  } else {
    steps.push({
      title: "Read the solution",
      body: `The coefficient of ${v} is already 1.`,
      expr: `${v} = ${formatNumberRich(x)}`,
    });
  }
  if (zero && satisfies(zero, v, x, angle)) {
    steps.push({ title: "Check", body: `Putting ${v} = ${formatNumberRich(x)} back in makes both sides equal.`, expr: `${v} = ${formatNumberRich(x)}` });
  }
  return ok(`${v} = ${formatNumberRich(x)}`, steps, [`${v} = ${formatNumberRich(x)}`]);
}

function pullRational(coeffs: number[], v: string, steps: Step[], roots: Root[]): number[] {
  let rest = coeffs.slice();
  const listed = new Set<string>();
  let guard = 0;
  while (degree(rest) >= 2 && guard < 8) {
    guard++;
    if (Math.abs(rest[0] ?? 1) < 1e-10) {
      steps.push({
        title: "Factor out zero",
        body: "There is no constant term, so 0 is a root.",
        expr: `${v} = 0`,
      });
      pushRoot(roots, { value: 0, exact: "0", complex: null });
      rest = rest.slice(1);
      continue;
    }
    const lead = asInt(rest[rest.length - 1] ?? 1) ?? 1;
    const constant = asInt(rest[0] ?? 0) ?? 0;
    const cands = rationalCandidates(lead, constant).filter((r) => Math.abs(evalPoly(rest, r)) < 1e-6);
    if (cands.length === 0) {
      if (!listed.has("none")) {
        listed.add("none");
        steps.push({
          title: "Rational root theorem",
          body: "None of the small rational candidates are roots, so the rest don't factor that cleanly.",
          expr: polyToString(rest, v),
        });
      }
      break;
    }
    const r = cands.sort((a, b) => Math.abs(a) - Math.abs(b))[0]!;
    const high = [...rest].reverse();
    const div = syntheticDivide(high, r);
    if (Math.abs(div.remainder) > 1e-5) break;
    const exact = formatNumberRich(r);
    steps.push({
      title: "Find a rational root",
      body: `Test ${v} = ${exact}. It makes the polynomial 0, so (${v} − ${exact}) is a factor.`,
      expr: syntheticText(high, r, div.quotHigh),
    });
    pushRoot(roots, { value: r, exact, complex: null });
    rest = div.quotHigh.slice().reverse().map((n) => snap(n));
    while (rest.length > 1 && Math.abs(rest[rest.length - 1] ?? 0) < 1e-10) rest.pop();
  }
  return rest;
}

function rationalCandidates(lead: number, constant: number): number[] {
  const set = new Set<number>();
  for (const p of divisors(constant)) {
    for (const q of divisors(lead)) {
      set.add(p / q);
      set.add(-p / q);
    }
  }
  return [...set];
}

function syntheticText(high: number[], root: number, quot: number[]): string {
  const top = high.map((n) => formatNumberRich(n)).join("  ");
  const q = quot.map((n) => formatNumberRich(n)).join("  ");
  return `synthetic ÷ (${`x − ${formatNumberRich(root)}`})\n${top}\nquotient ${q}`;
}

function solveQuadraticNumeric(a: number, b: number, c: number, v: string): { steps: Step[]; roots: (Omit<Root, "mult"> & { mult?: number })[] } {
  const D = snap(b * b - 4 * a * c);
  const steps: Step[] = [
    {
      title: "Identify a, b, and c",
      body: "The equation is a·x² + b·x + c = 0.",
      expr: `a = ${formatNumberRich(a)},  b = ${formatNumberRich(b)},  c = ${formatNumberRich(c)}`,
    },
    {
      title: "Discriminant",
      body: "D = b² − 4ac. Positive means two real roots, zero means one, negative means a complex pair.",
      expr: `D = (${formatNumberRich(b)})² − 4·${formatNumberRich(a)}·${formatNumberRich(c)} = ${formatNumberRich(D)}`,
    },
  ];
  const roots: (Omit<Root, "mult"> & { mult?: number })[] = [];
  if (D < 0) {
    const re = snap(-b / (2 * a));
    const im = snap(Math.sqrt(-D) / (2 * a));
    const plus = formatComplexPair(re, Math.abs(im));
    const minus = formatComplexPair(re, -Math.abs(im));
    steps.push({
      title: "Complex roots",
      body: "D is negative, so the square root brings in i. The roots are conjugates.",
      expr: `${v} = ${plus}    or    ${v} = ${minus}`,
    });
    roots.push({ value: re, exact: plus, complex: plus }, { value: re, exact: minus, complex: minus });
    return { steps, roots };
  }
  const sq = Math.sqrt(D);
  const perfect = asInt(D) !== null && asInt(Math.sqrt(D)) !== null && Math.abs(Math.round(Math.sqrt(D)) ** 2 - D) < 1e-6;
  const r1 = snap((-b + sq) / (2 * a));
  const r2 = snap((-b - sq) / (2 * a));
  if (Math.abs(D) < 1e-10) {
    steps.push({
      title: "One repeated root",
      body: "D = 0, so x = −b / (2a).",
      expr: `${v} = ${formatNumberRich(r1)}`,
    });
    roots.push({ value: r1, exact: formatNumberRich(r1), complex: null, mult: 2 });
    return { steps, roots };
  }
  const radical = perfect ? formatNumberRich(Math.round(Math.sqrt(D))) : `√${formatNumberRich(D)}`;
  steps.push({
    title: "Quadratic formula",
    body: "x = (−b ± √D) / (2a).",
    expr: `${v} = (−(${formatNumberRich(b)}) ± ${radical}) / ${formatNumberRich(2 * a)}`,
  });
  steps.push({
    title: "Both roots",
    body: "Evaluate the plus and the minus.",
    expr: `${v} = ${formatNumberRich(r1)}    or    ${v} = ${formatNumberRich(r2)}`,
  });
  roots.push(
    { value: r1, exact: formatNumberRich(r1), complex: null },
    { value: r2, exact: formatNumberRich(r2), complex: null },
  );
  return { steps, roots };
}

function formatComplexPair(re: number, im: number): string {
  return formatValue(math.complex(re, im));
}

function rootsFromComplex(coeffs: number[]): Omit<Root, "mult">[] {
  const raw = complexRoots(coeffs);
  const out: Omit<Root, "mult">[] = [];
  for (const r of raw) {
    if (Math.abs(r.im) < 1e-6) {
      const x = newtonReal(coeffs, r.re);
      const frac = nearFraction(x, 64);
      const exact =
        frac && Math.abs(evalPoly(coeffs, frac.num / frac.den)) < 1e-6
          ? formatNumberRich(frac.num / frac.den)
          : formatNumberRich(x);
      const value = frac && Math.abs(evalPoly(coeffs, frac.num / frac.den)) < 1e-6 ? frac.num / frac.den : x;
      out.push({ value, exact, complex: null });
    } else if (r.im > 0 || true) {
      out.push({
        value: r.re,
        exact: formatComplexPair(snap(r.re), snap(r.im)),
        complex: formatComplexPair(snap(r.re), snap(r.im)),
      });
    }
  }
  return out;
}

function solveSymbolic(poly: Extract<Poly, { kind: "symbolic" }>, v: string, intro: Step[]): Outcome | null {
  const coeffs = poly.coeffs;
  if (coeffs.some((c) => dependsOn(math.parse(c), v))) return null;
  const deg = degree(coeffs);
  const steps = [
    ...intro,
    {
      title: "Collect powers",
      body: `Treat other letters as known constants and write a polynomial in ${v}.`,
      expr: `${symbolicPolyToString(coeffs, v)} = 0`,
    },
  ];
  if (deg === 1) {
    const B = coeffs[0] ?? "0";
    const A = coeffs[1] ?? "0";
    if (isZeroExpr(A)) {
      if (isZeroExpr(B)) return ok(`True for every ${v}`, steps, [`every ${v}`]);
      return ok("No solution", [...steps, { title: "No balance", body: "The variable cancelled and the constants still disagree." }], ["no solution"]);
    }
    let sol = `-(${B})/(${A})`;
    try {
      sol = math.simplify(sol).toString();
    } catch {
      /* keep */
    }
    steps.push({
      title: "Isolate the variable",
      body: `Subtract the constant part, then divide by the coefficient of ${v}.`,
      expr: `${v} = ${pretty(sol)}`,
    });
    return ok(`${v} = ${pretty(sol)}`, steps, [`${v} = ${pretty(sol)}`]);
  }
  if (deg === 2) {
    const C = coeffs[0] ?? "0";
    const B = coeffs[1] ?? "0";
    const A = coeffs[2] ?? "0";
    let disc = `(${B})^2-4*(${A})*(${C})`;
    try {
      disc = math.simplify(disc).toString();
    } catch {
      /* keep */
    }
    steps.push({
      title: "Quadratic formula",
      body: "a, b, and c may still contain other letters. The same formula applies.",
      expr: `D = ${pretty(disc)}`,
    });
    const plus = `(-(${B})+sqrt(${disc}))/(2*(${A}))`;
    const minus = `(-(${B})-sqrt(${disc}))/(2*(${A}))`;
    let p = plus;
    let m = minus;
    try {
      p = math.simplify(plus).toString();
      m = math.simplify(minus).toString();
    } catch {
      /* keep */
    }
    const left = pretty(p);
    const right = pretty(m);
    steps.push({
      title: "Two branches",
      body: "One root uses the plus before the square root, the other uses the minus.",
      expr: `${v} = ${left}    or    ${v} = ${right}`,
    });
    return ok(`${v} = ${left}   or   ${v} = ${right}`, steps, [`${v} = ${left}`, `${v} = ${right}`], "If the discriminant is negative, read the square root as an imaginary number.");
  }
  return null;
}

type Spec =
  | { kind: "sin" | "cos" | "tan" | "exp" | "sqrt" | "cbrt" | "abs"; arg: string }
  | { kind: "log"; arg: string; base: "e" | "10" }
  | { kind: "pow"; base: string; exp: string };

function classify(node: MathNode, v: string): Spec | null {
  const u = unwrap(node);
  const name = fnName(u);
  if (name && ["sin", "cos", "tan", "exp", "sqrt", "cbrt", "abs", "log", "log10"].includes(name)) {
    if (!dependsOn(u, v)) return null;
    const arg = (u as MathNode & { args: MathNode[] }).args?.[0];
    if (!arg) return null;
    if (name === "log") return { kind: "log", base: "e", arg: arg.toString() };
    if (name === "log10") return { kind: "log", base: "10", arg: arg.toString() };
    return { kind: name as "sin", arg: arg.toString() };
  }
  const op = opOf(u);
  if (op?.op === "^" && op.args.length === 2) {
    const [base, exp] = op.args;
    if (!base || !exp) return null;
    if (dependsOn(exp, v) && !dependsOn(base, v)) return { kind: "pow", base: base.toString(), exp: exp.toString() };
  }
  return null;
}

function containsNode(parent: MathNode, child: MathNode): boolean {
  if (parent === child) return false;
  let yes = false;
  parent.traverse((n) => {
    if (n === child) yes = true;
  });
  return yes;
}

function trySpecial(zero: string, v: string, angle: AngleMode, intro: Step[], depth: number): Outcome | null {
  let root: MathNode;
  try {
    root = math.parse(zero);
  } catch {
    return null;
  }
  const found: { node: MathNode; spec: Spec }[] = [];
  root.traverse((n: MathNode) => {
    const spec = classify(n, v);
    if (spec) found.push({ node: n, spec });
  });
  const outer = found.filter((s) => !found.some((o) => containsNode(o.node, s.node)));
  if (outer.length !== 1) return null;
  const target = outer[0]!;
  const replaced = root.transform((n: MathNode) => (n === target.node ? math.parse("__t") : n));
  const poly = getPoly(replaced.toString(), "__t");
  if (!poly || poly.kind !== "numeric" || degree(poly.coeffs) < 1 || degree(poly.coeffs) > 2) {
    return null;
  }
  const tValues: number[] = [];
  if (degree(poly.coeffs) === 1) {
    const a = poly.coeffs[1] ?? 0;
    const b = poly.coeffs[0] ?? 0;
    if (Math.abs(a) < 1e-12) return null;
    tValues.push(snap(-b / a));
  } else {
    const quad = solveQuadraticNumeric(poly.coeffs[2] ?? 0, poly.coeffs[1] ?? 0, poly.coeffs[0] ?? 0, "t");
    for (const r of quad.roots) if (!r.complex) tValues.push(r.value);
  }
  if (tValues.length === 0) return null;
  const mergedSteps: Step[] = [...intro];
  const answers: string[] = [];
  let headlineBits: string[] = [];
  for (const t of tValues) {
    const piece = invertSpec(target.spec, t, v, angle, depth, zero);
    if (!piece || !piece.ok) continue;
    mergedSteps.push(...piece.steps);
    for (const a of piece.answers) if (!answers.includes(a)) answers.push(a);
    headlineBits.push(piece.headline);
  }
  if (answers.length === 0) return null;
  headlineBits = [...new Set(headlineBits)];
  return ok(answers.length <= 4 ? answers.join("   or   ") : headlineBits.join("  ·  "), mergedSteps, answers, angle === "deg" ? "General solutions use degrees." : "General solutions use radians. n is any integer.");
}

function linearOf(expr: string, v: string): { a: number; c: number } | null {
  const p = getPoly(expr, v);
  if (!p || p.kind !== "numeric") return null;
  if (p.coeffs.length === 1) return { a: 0, c: p.coeffs[0] ?? 0 };
  if (p.coeffs.length === 2) return { a: p.coeffs[1] ?? 0, c: p.coeffs[0] ?? 0 };
  return null;
}

function invertSpec(spec: Spec, t: number, v: string, angle: AngleMode, depth: number, originalZero: string): Outcome | null {
  if (spec.kind === "sin" || spec.kind === "cos" || spec.kind === "tan") {
    return solveTrig(spec.kind, t, spec.arg, v, angle);
  }
  if (spec.kind === "sqrt") {
    if (t < -1e-9) {
      return ok("No real solution", [{ title: "Domain", body: "A square root cannot equal a negative number.", expr: `√… = ${formatNumberRich(t)}` }], ["no real solution"]);
    }
    const target = snap(t * t);
    const inner = solveZero(`(${spec.arg})-(${target})`, angle, v, [
      { title: "Undo the square root", body: "Square both sides. We'll throw out any result that fails the original equation.", expr: `${pretty(spec.arg)} = ${formatNumberRich(target)}` },
    ], depth + 1);
    return filterByOriginal(inner, originalZero, v, angle);
  }
  if (spec.kind === "cbrt") {
    const target = snap(t ** 3);
    return solveZero(`(${spec.arg})-(${target})`, angle, v, [
      { title: "Undo the cube root", body: "Cube both sides.", expr: `${pretty(spec.arg)} = ${formatNumberRich(target)}` },
    ], depth + 1);
  }
  if (spec.kind === "abs") {
    if (t < -1e-9) {
      return ok("No solution", [{ title: "Absolute value", body: "An absolute value is never negative.", expr: `|…| = ${formatNumberRich(t)}` }], ["no solution"]);
    }
    const left = solveZero(`(${spec.arg})-(${t})`, angle, v, [
      { title: "Split the absolute value", body: "Either the inside equals the value, or it equals its negative.", expr: `${pretty(spec.arg)} = ${formatNumberRich(t)}` },
    ], depth + 1);
    const right = solveZero(`(${spec.arg})-(${-t})`, angle, v, [
      { title: "Negative branch", body: "Now solve the inside equal to the opposite value.", expr: `${pretty(spec.arg)} = ${formatNumberRich(-t)}` },
    ], depth + 1);
    return mergeOutcomes([left, right], originalZero, v, angle);
  }
  if (spec.kind === "exp" || spec.kind === "pow" || spec.kind === "log") {
    return solveExpLog(spec, t, v, angle, depth);
  }
  return null;
}

function filterByOriginal(inner: Outcome | null, zero: string, v: string, angle: AngleMode): Outcome | null {
  if (!inner || !inner.ok) return inner;
  const kept: string[] = [];
  const steps = [...inner.steps];
  for (const ans of inner.answers) {
    const m = ans.match(/=\s*([^()]+)/);
    const num = m ? Number(String(m[1]).replace("−", "-")) : NaN;
    if (!Number.isFinite(num)) {
      kept.push(ans);
      continue;
    }
    if (satisfies(zero, v, num, angle)) kept.push(ans);
    else {
      steps.push({
        title: "Reject an extra root",
        body: "Squaring can invent solutions. This one does not fit the original equation.",
        expr: ans,
      });
    }
  }
  if (kept.length === 0) return ok("No solution", steps, ["no solution"]);
  return ok(kept.join("   or   "), steps, kept, inner.note);
}

function mergeOutcomes(parts: Array<Outcome | null>, zero: string, v: string, angle: AngleMode): Outcome | null {
  const steps: Step[] = [];
  const answers: string[] = [];
  for (const p of parts) {
    if (!p || !p.ok) continue;
    const filtered = filterByOriginal(p, zero, v, angle);
    if (!filtered || !filtered.ok) continue;
    steps.push(...filtered.steps);
    for (const a of filtered.answers) {
      if (a !== "no solution" && !answers.includes(a)) answers.push(a);
    }
  }
  if (answers.length === 0) return ok("No solution", steps, ["no solution"]);
  return ok(answers.join("   or   "), steps, answers);
}

function solveExpLog(spec: Spec, t: number, v: string, angle: AngleMode, depth: number): Outcome | null {
  if (spec.kind === "exp") {
    if (t <= 0) return ok("No real solution", [{ title: "Exponential range", body: "e to any real power is positive, so it cannot equal a negative number or zero." }], ["no real solution"]);
    const target = Math.log(t);
    return solveZero(`(${spec.arg})-(${target})`, angle, v, [
      { title: "Take the natural log", body: "ln is the inverse of e^.", expr: `${pretty(spec.arg)} = ln(${formatNumberRich(t)}) = ${formatNumberRich(target)}` },
    ], depth + 1);
  }
  if (spec.kind === "pow") {
    const base = evalConst(spec.base);
    if (base === null || base <= 0 || Math.abs(base - 1) < 1e-12) return null;
    if (t <= 0) return ok("No real solution", [{ title: "Range", body: `${formatNumberRich(base)} raised to a real power stays positive.` }], ["no real solution"]);
    const target = Math.log(t) / Math.log(base);
    return solveZero(`(${spec.exp})-(${target})`, angle, v, [
      {
        title: "Take a logarithm",
        body: `Use log base ${formatNumberRich(base)} on both sides, which is ln(value) / ln(base).`,
        expr: `${pretty(spec.exp)} = ${formatNumberRich(target)}`,
      },
    ], depth + 1);
  }
  if (spec.kind === "log") {
    const argValue = spec.base === "e" ? Math.exp(t) : 10 ** t;
    return solveZero(`(${spec.arg})-(${argValue})`, angle, v, [
      {
        title: spec.base === "e" ? "Rewrite the natural log" : "Rewrite the log",
        body: spec.base === "e" ? "ln(u) = k means u = e^k." : "log(u) = k means u = 10^k.",
        expr: `${pretty(spec.arg)} = ${formatNumberRich(argValue)}`,
      },
    ], depth + 1);
  }
  return null;
}

function solveTrig(kind: "sin" | "cos" | "tan", k: number, arg: string, v: string, angle: AngleMode): Outcome | null {
  if ((kind === "sin" || kind === "cos") && Math.abs(k) > 1 + 1e-9) {
    return ok("No solution", [{ title: "Range", body: `${kind} stays between −1 and 1, so it never equals ${formatNumberRich(k)}.` }], ["no solution"]);
  }
  const lc = linearOf(arg, v);
  if (!lc || Math.abs(lc.a) < 1e-12) return null;
  const alpha = kind === "sin" ? Math.asin(clamp1(k)) : kind === "cos" ? Math.acos(clamp1(k)) : Math.atan(k);
  const steps: Step[] = [
    {
      title: `Isolate ${kind}`,
      body: `The inside of ${kind} is a line: ${pretty(arg)}.`,
      expr: `${kind}(${pretty(arg)}) = ${formatNumberRich(k)}`,
    },
  ];
  const families: string[] = [];
  const unit = angle === "deg" ? "degrees" : "radians";
  if (kind === "sin") {
    const period = (2 * Math.PI) / lc.a;
    const first = (alpha - lc.c) / lc.a;
    const second = (Math.PI - alpha - lc.c) / lc.a;
    families.push(renderFamily(v, first, period, angle));
    families.push(renderFamily(v, second, period, angle));
    steps.push({
      title: "General sine solution",
      body: `In ${unit}, sin θ = ${formatNumberRich(k)} when θ is the reference angle, or that angle reflected across 90°, plus full turns.`,
      expr: families.join("\n"),
    });
  } else if (kind === "cos") {
    const period = (2 * Math.PI) / lc.a;
    const first = (alpha - lc.c) / lc.a;
    const second = (-alpha - lc.c) / lc.a;
    families.push(renderFamily(v, first, period, angle));
    families.push(renderFamily(v, second, period, angle));
    steps.push({
      title: "General cosine solution",
      body: `cos θ = ${formatNumberRich(k)} at ± the reference angle, plus full turns.`,
      expr: families.join("\n"),
    });
  } else {
    const period = Math.PI / lc.a;
    const first = (alpha - lc.c) / lc.a;
    families.push(renderFamily(v, first, period, angle));
    steps.push({
      title: "General tangent solution",
      body: "Tangent repeats every half turn, so there is one family.",
      expr: families.join("\n"),
    });
  }
  const samples = sampleFamily(kind, k, lc.a, lc.c, angle);
  if (samples.length) {
    steps.push({
      title: "A few values",
      body: "These are the general solution with small integers n.",
      expr: samples.map((n) => `${v} ≈ ${formatNumberRich(n)}`).join(",  "),
    });
  }
  const answers = families.map((f) => f);
  return ok(answers.join("   or   "), steps, answers);
}

function clamp1(k: number): number {
  return Math.max(-1, Math.min(1, k));
}

function formatPiMultiple(rad: number): string | null {
  const k = rad / Math.PI;
  const f = nearFraction(k, 48);
  if (!f || Math.abs(f.num / f.den - k) > 1e-7) return null;
  const num = f.num;
  const den = f.den;
  if (num === 0) return "0";
  const sign = num < 0 ? "−" : "";
  const n = Math.abs(num);
  if (den === 1) return n === 1 ? `${sign}π` : `${sign}${n}π`;
  if (n === 1) return `${sign}π/${den}`;
  return `${sign}${n}π/${den}`;
}

function renderFamily(v: string, constant: number, period: number, angle: AngleMode): string {
  const c = angle === "deg" ? constant * (180 / Math.PI) : constant;
  const p = angle === "deg" ? period * (180 / Math.PI) : period;
  const cText = angle === "deg" ? formatDeg(c) : (formatPiMultiple(c) ?? formatNumberRich(c));
  const pText = angle === "deg" ? formatDeg(p) : (formatPiMultiple(p) ?? formatNumberRich(p));
  if (pText === "0") return `${v} = ${cText}`;
  return `${v} = ${joinConstPeriod(cText, pText)}`;
}

function formatDeg(n: number): string {
  if (Math.abs(n) < 1e-8) return "0";
  if (Math.abs(n - Math.round(n)) < 1e-6) return String(Math.round(n));
  return formatNumberRich(n);
}

function joinConstPeriod(cText: string, pText: string): string {
  const n = nTerm(pText);
  if (cText === "0") return n.startsWith("−") ? n : n;
  if (n.startsWith("−")) return `${cText} − ${n.slice(1)}`;
  return `${cText} + ${n}`;
}

function nTerm(pText: string): string {
  if (pText === "0") return "0";
  if (pText === "1") return "n";
  if (pText === "−1") return "−n";
  if (pText.startsWith("−")) return `−${nTerm(pText.slice(1))}`;
  if (/^[0-9]+$/.test(pText)) return `${pText}n`;
  if (/^[0-9]*π$/.test(pText)) return `${pText}n`;
  if (/^π\/[0-9]+$/.test(pText)) return `πn/${pText.slice(2)}`;
  if (/^[0-9]+π\/[0-9]+$/.test(pText)) {
    const [num, den] = pText.split("π/");
    return `${num}πn/${den}`;
  }
  return `(${pText})n`;
}

function sampleFamily(kind: "sin" | "cos" | "tan", k: number, a: number, c: number, angle: AngleMode): number[] {
  const alpha = kind === "sin" ? Math.asin(clamp1(k)) : kind === "cos" ? Math.acos(clamp1(k)) : Math.atan(k);
  const bases =
    kind === "tan" ? [alpha] : kind === "sin" ? [alpha, Math.PI - alpha] : [alpha, -alpha];
  const period = kind === "tan" ? Math.PI : 2 * Math.PI;
  const vals: number[] = [];
  for (const base of bases) {
    for (let n = -2; n <= 2; n++) {
      const theta = base + period * n;
      const x = (theta - c) / a;
      const xShown = angle === "deg" ? x : x;
      if (Number.isFinite(xShown) && Math.abs(xShown) <= (angle === "deg" ? 720 : 20)) vals.push(snap(xShown));
    }
  }
  const uniq = vals.filter((x, i) => vals.findIndex((y) => Math.abs(y - x) < 1e-4) === i);
  return uniq.sort((p, q) => p - q).slice(0, 6);
}

function solveNumerically(zero: string, v: string, angle: AngleMode, intro: Step[]): Outcome {
  const compiled = math.parse(zero).compile();
  const base = angleScope(angle);
  const f = (x: number) => {
    try {
      const y = compiled.evaluate({ ...base, [v]: x }) as unknown;
      return typeof y === "number" ? y : NaN;
    } catch {
      return NaN;
    }
  };
  const roots: number[] = [];
  const lo = -20;
  const hi = 20;
  const stepsN = 800;
  let prevX = lo;
  let prevY = f(lo);
  for (let i = 1; i <= stepsN; i++) {
    const x = lo + ((hi - lo) * i) / stepsN;
    const y = f(x);
    if (Number.isFinite(y) && Math.abs(y) < 1e-7) roots.push(x);
    else if (Number.isFinite(prevY) && Number.isFinite(y) && prevY * y < 0) roots.push(bisect(f, prevX, x));
    prevX = x;
    prevY = y;
  }
  const uniq = roots
    .filter((r) => Number.isFinite(r))
    .sort((a, b) => a - b)
    .filter((r, i, arr) => arr.findIndex((o) => Math.abs(o - r) < 1e-3) === i)
    .slice(0, 8);
  const steps: Step[] = [
    ...intro,
    {
      title: "Numerical search",
      body: "This isn't a linear, quadratic, or standard trig / log / exponential equation, so Zhina searched the interval from −20 to 20 and tightened each sign change with bisection.",
      expr: `${v} ∈ [−20, 20]`,
    },
  ];
  if (uniq.length === 0) {
    return ok("No solution found on [−20, 20]", steps, ["none found in [−20, 20]"], "Try Graph to see if the curves meet outside this window.");
  }
  const answers = uniq.map((r) => `${v} ≈ ${formatNumberRich(r)}`);
  steps.push({ title: "Approximations", body: "These values make the two sides agree to several decimals.", expr: answers.join("\n") });
  return ok(answers.join("   or   "), steps, answers, "These are approximations, not exact forms.");
}

function bisect(f: (x: number) => number, a: number, b: number): number {
  let lo = a;
  let hi = b;
  let flo = f(lo);
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    const fm = f(mid);
    if (!Number.isFinite(fm) || Math.abs(fm) < 1e-12 || Math.abs(hi - lo) < 1e-12) return snap(mid);
    if (flo * fm <= 0) {
      hi = mid;
    } else {
      lo = mid;
      flo = fm;
    }
  }
  return snap((lo + hi) / 2);
}

function solveInequality(rel: Relation, angle: AngleMode, variable?: string): Outcome {
  const zero = makeZero(rel.left, rel.right);
  const symbols = symbolsIn(zero);
  const v = pickVariable(symbols, variable);
  const poly = getPoly(zero, v);
  if (!poly || poly.kind !== "numeric" || degree(poly.coeffs) !== 1) {
    return fail("Zhina solves linear inequalities, such as 2x + 3 < 11.");
  }
  const a = poly.coeffs[1] ?? 0;
  const b = poly.coeffs[0] ?? 0;
  if (Math.abs(a) < 1e-12) {
    const holds = compare(b, 0, rel.op);
    return ok(holds ? "True for every number" : "No solution", [
      { title: "The variable cancelled", body: holds ? "What remains is a true comparison." : "What remains is a false comparison.", expr: `${formatNumberRich(b)} ${rel.op} 0` },
    ]);
  }
  const boundary = snap(-b / a);
  const flip = a < 0;
  const op = flip ? flipOp(rel.op) : rel.op;
  const steps: Step[] = [
    {
      title: "Start with the inequality",
      body: "Keep the inequality sign as you move terms. Only multiplying or dividing by a negative flips it.",
      expr: `${pretty(preprocess(rel.left))} ${rel.op} ${pretty(preprocess(rel.right))}`,
    },
    {
      title: "Bring terms together",
      body: "Subtract the right side from the left.",
      expr: `${polyToString(poly.coeffs, v)} ${rel.op} 0`,
    },
  ];
  if (Math.abs(b) > 1e-12) {
    steps.push({
      title: "Move the constant",
      body: `Add ${formatNumberRich(-b)} to both sides. Adding does not flip the sign.`,
      expr: `${fmtCoef(a, v)} ${rel.op} ${formatNumberRich(-b)}`,
    });
  }
  steps.push({
    title: flip ? "Divide and flip the sign" : "Divide",
    body: flip
      ? `Divide by ${formatNumberRich(a)}. That number is negative, so the inequality flips.`
      : `Divide by ${formatNumberRich(a)}. It is positive, so the sign stays.`,
    expr: `${v} ${op} ${formatNumberRich(boundary)}`,
  });
  return ok(`${v} ${op} ${formatNumberRich(boundary)}`, steps, [`${v} ${op} ${formatNumberRich(boundary)}`]);
}

function compare(left: number, right: number, op: string): boolean {
  if (op === "<") return left < right;
  if (op === ">") return left > right;
  if (op === "<=") return left <= right;
  if (op === ">=") return left >= right;
  return Math.abs(left - right) < 1e-9;
}

function flipOp(op: string): string {
  if (op === "<") return ">";
  if (op === ">") return "<";
  if (op === "<=") return ">=";
  if (op === ">=") return "<=";
  return op;
}

function solveSystem(parts: string[]): Outcome {
  const rels: Relation[] = [];
  for (const p of parts) {
    const rel = splitRelation(p);
    if (!rel || (rel.op !== "=" && rel.op !== "==")) {
      return fail("A system needs one equation per line, each with a single equals sign.");
    }
    rels.push(rel);
  }
  const zeros = rels.map((r) => makeZero(r.left, r.right));
  const vars: string[] = [];
  for (const z of zeros) {
    for (const s of symbolsIn(z)) if (!vars.includes(s)) vars.push(s);
  }
  if (vars.length === 0) return fail("Those equations don't have any variables.");
  if (vars.length > 4) return fail("Zhina solves linear systems with up to 4 unknowns.");
  const rows: number[][] = [];
  for (const z of zeros) {
    const row = linearRow(z, vars);
    if (!row) return fail("Every equation in a system needs to be linear, like 2x + y = 7.");
    const rhs = -(row[row.length - 1] ?? 0);
    rows.push([...row.slice(0, -1).map((n) => snap(n)), snap(rhs)]);
  }
  const steps: Step[] = [
    {
      title: "Write each equation",
      body: "A linear system is ready for elimination once every variable lines up.",
      expr: rels.map((r) => `${pretty(preprocess(r.left))} = ${pretty(preprocess(r.right))}`).join("\n"),
    },
  ];
  const eliminated = rref(rows, steps);
  return readSystem(eliminated, vars, steps);
}

function linearRow(zero: string, vars: string[]): number[] | null {
  try {
    const coeffs: number[] = [];
    for (const v of vars) {
      const d = math.simplify(math.derivative(zero, v)).toString();
      const n = evalConst(d);
      if (n === null) return null;
      const d2 = math.simplify(math.derivative(d, v)).toString();
      if (!isZeroExpr(d2)) return null;
      coeffs.push(n);
    }
    const scope: Record<string, number> = {};
    for (const v of vars) scope[v] = 0;
    const c = math.evaluate(zero, scope) as unknown;
    if (typeof c !== "number" || !Number.isFinite(c)) return null;
    return [...coeffs, snap(c)];
  } catch {
    return null;
  }
}

function rref(input: number[][], steps: Step[]): number[][] {
  const m = input.map((r) => r.map((v) => snap(v)));
  const R = m.length;
  const C = m[0]?.length ?? 0;
  steps.push({
    title: "Augmented matrix",
    body: "Each row is an equation. The last column is the number on the right of the equals sign.",
    expr: formatRows(m),
  });
  let row = 0;
  for (let col = 0; col < C - 1 && row < R; col++) {
    let piv = row;
    for (let i = row + 1; i < R; i++) if (Math.abs(m[i]?.[col] ?? 0) > Math.abs(m[piv]?.[col] ?? 0)) piv = i;
    if (Math.abs(m[piv]?.[col] ?? 0) < 1e-10) continue;
    if (piv !== row) {
      const tmp = m[piv]!;
      m[piv] = m[row]!;
      m[row] = tmp;
      steps.push({ title: "Swap rows", body: `Swap R${row + 1} and R${piv + 1} so the pivot is easier to use.`, expr: formatRows(m) });
    }
    const pv = m[row]?.[col] ?? 1;
    if (Math.abs(pv - 1) > 1e-10) {
      for (let j = col; j < C; j++) m[row]![j] = snap((m[row]![j] ?? 0) / pv);
      steps.push({
        title: "Scale the pivot",
        body: `Divide R${row + 1} by ${formatNumberRich(pv)} so the leading entry is 1.`,
        expr: formatRows(m),
      });
    }
    for (let i = 0; i < R; i++) {
      if (i === row) continue;
      const f = m[i]?.[col] ?? 0;
      if (Math.abs(f) < 1e-10) continue;
      for (let j = col; j < C; j++) m[i]![j] = snap((m[i]![j] ?? 0) - f * (m[row]![j] ?? 0));
      steps.push({
        title: "Clear the column",
        body:
          f > 0
            ? `R${i + 1} = R${i + 1} − ${formatNumberRich(f)}·R${row + 1}`
            : `R${i + 1} = R${i + 1} + ${formatNumberRich(-f)}·R${row + 1}`,
        expr: formatRows(m),
      });
    }
    row++;
  }
  return m;
}

function formatRows(m: number[][]): string {
  return m.map((r) => r.map((n) => formatNumberRich(n)).join("   ")).join("\n");
}

function readSystem(m: number[][], vars: string[], steps: Step[]): Outcome {
  const C = m[0]?.length ?? 0;
  for (const row of m) {
    const coeffs = row.slice(0, -1);
    const rhs = row[row.length - 1] ?? 0;
    if (coeffs.every((n) => Math.abs(n) < 1e-8) && Math.abs(rhs) > 1e-7) {
      steps.push({ title: "Contradiction", body: "A row became 0 = a nonzero number, so the equations disagree.", expr: `0 = ${formatNumberRich(rhs)}` });
      return ok("No solution", steps, ["no solution"]);
    }
  }
  const pivotOf = new Map<number, number>();
  for (let r = 0; r < m.length; r++) {
    const col = (m[r] ?? []).findIndex((n, j) => j < C - 1 && Math.abs(n) > 1e-8);
    if (col >= 0) pivotOf.set(col, r);
  }
  const free = vars.map((_, i) => i).filter((i) => !pivotOf.has(i));
  if (free.length > 0) {
    steps.push({
      title: "Free variables",
      body: `There are fewer pivots than unknowns. ${free.map((i) => vars[i]).join(", ")} can be chosen freely, so there are infinitely many solutions.`,
      expr: formatRows(m),
    });
    return ok("Infinitely many solutions", steps, ["infinitely many solutions"], "The reduced matrix shows which variables are free.");
  }
  const answers = vars.map((name, i) => {
    const r = pivotOf.get(i)!;
    const val = m[r]?.[C - 1] ?? 0;
    return `${name} = ${formatNumberRich(val)}`;
  });
  steps.push({ title: "Read the solution", body: "Each pivot row is now a variable equal to a number.", expr: answers.join("\n") });
  return ok(answers.join("   ·   "), steps, answers);
}

function simplifyExpression(raw: string, angle: AngleMode): Outcome {
  const expr = preprocess(raw);
  const symbols = symbolsIn(expr);
  const steps: Step[] = [{ title: "Expression", body: "Start from what was typed.", expr: pretty(expr) }];
  let simplified = expr;
  try {
    simplified = math.simplify(expr).toString();
  } catch {
    simplified = expr;
  }
  if (simplified.replace(/\s/g, "") !== expr.replace(/\s/g, "")) {
    steps.push({ title: "Simplify", body: "Combine like terms.", expr: pretty(simplified) });
  }
  try {
    const expanded = math.rationalize(expr).toString();
    if (expanded.replace(/\s/g, "") !== simplified.replace(/\s/g, "") && expanded.replace(/\s/g, "") !== expr.replace(/\s/g, "")) {
      steps.push({ title: "Expand", body: "Multiply products out.", expr: pretty(expanded) });
      simplified = expanded;
    }
  } catch {
    /* not a rational expression */
  }
  if (symbols.length === 0) {
    try {
      const value = math.evaluate(expr, angleScope(angle)) as unknown;
      const text = formatValue(value);
      if (text !== pretty(simplified) && text !== simplified) {
        steps.push({ title: "Value", body: angle === "deg" ? "Trig functions are in degrees." : "Compute the number.", expr: text });
      }
      return ok(text, steps, [text]);
    } catch (err) {
      const msg = err instanceof Error ? err.message.split("\n")[0] : "Couldn't evaluate that.";
      return fail(msg);
    }
  }
  if (symbols.length === 1) {
    const poly = getPoly(expr, symbols[0]!);
    if (poly?.kind === "numeric" && degree(poly.coeffs) >= 2) {
      const dummy: Root[] = [];
      const local: Step[] = [];
      const rest = pullRational(poly.coeffs.slice(), symbols[0]!, local, dummy);
      if (dummy.length) {
        steps.push(...local);
        const shown = dummy.map((r) => `(${symbols[0]} − ${r.exact})`).join("");
        const leftover = degree(rest) >= 1 ? `(${polyToString(rest, symbols[0]!)})` : "";
        steps.push({ title: "Factored pieces", body: "These linear factors come from the rational roots.", expr: `${shown}${leftover}` });
      }
    }
  }
  const headline = pretty(simplified);
  return ok(headline, steps, [headline], symbols.length ? `Still depends on ${symbols.join(", ")}.` : undefined);
}
