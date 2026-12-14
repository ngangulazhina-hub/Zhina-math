import assert from "node:assert/strict";
import { differentiate, integrate } from "./calculus.ts";
import { evaluateExpr } from "./engine.ts";
import { runMatrix } from "./matrix.ts";
import { preprocess } from "./preprocess.ts";
import { solveProblem } from "./solve.ts";
import { baseConvert, combinatorics, convertUnit, percentOf, statsReport } from "./tools.ts";

function answersOf(raw: string, angle: "deg" | "rad" = "rad", variable?: string): string {
  const out = solveProblem(raw, angle, variable);
  if (!out.ok) throw new Error(`${raw} → ${out.error}`);
  return `${out.headline} || ${out.answers.join(" ;; ")} || steps:${out.steps.length}`;
}

const evalDeg = evaluateExpr("sin(30)", "deg");
assert.equal(evalDeg.text, "1/2", `sin30 deg got ${evalDeg.text}`);

const evalRad = evaluateExpr("sin(pi/6)", "rad");
assert.ok(evalRad.text === "1/2" || evalRad.text.startsWith("0.5"), evalRad.text);

assert.equal(evaluateExpr("2+2*3", "rad").text, "8");
assert.equal(evaluateExpr("2x+5", "rad", { x: 2 }).text, "9");
assert.equal(evaluateExpr("|-4|", "rad").text, "4");
assert.equal(evaluateExpr("ln(e)", "rad").text, "1");
assert.equal(evaluateExpr("log(1000)", "rad").text, "3");
assert.equal(evaluateExpr("50%", "rad").text, "1/2");

const linear = answersOf("2x+5=13");
assert.ok(linear.includes("x = 4"), linear);

const quad = answersOf("x^2-5x+6=0");
assert.ok(quad.includes("x = 2") && quad.includes("x = 3"), quad);

const repeated = answersOf("x^2-2x+1=0");
assert.ok(repeated.includes("x = 1"), repeated);

const complex = answersOf("x^2+1=0");
assert.ok(complex.includes("i"), complex);

const trig = answersOf("sin(x)=1/2", "rad");
assert.ok(trig.includes("π/6") || trig.includes("pi"), trig);

const pow = answersOf("2^x=32");
assert.ok(pow.includes("x = 5"), pow);

const sq = answersOf("sqrt(x+1)=x-1");
assert.ok(sq.includes("3"), sq);
assert.ok(!sq.includes("x = 0"), sq);

const abs = answersOf("|2x-4|=6");
assert.ok(abs.includes("5") && abs.includes("−1") || abs.includes("-1") || abs.includes("x = -1"), abs);

const system = answersOf("2x + y = 7; x - y = 1");
assert.ok(system.includes("8/3") && system.includes("5/3"), system);

const cubic = answersOf("x^3-6x^2+11x-6=0");
assert.ok(cubic.includes("x = 1") && cubic.includes("x = 2") && cubic.includes("x = 3"), cubic);

const ineq = answersOf("2x+3<11");
assert.ok(ineq.includes("x < 4"), ineq);

const simp = answersOf("2x+3x");
assert.ok(simp.includes("5x") || simp.includes("5·x"), simp);

const d = differentiate("x^3+2x", "x");
assert.ok(d.ok && (d.headline.includes("3") && d.headline.includes("x")), d.ok ? d.headline : d.error);

const integ = integrate("x^2", "x");
assert.ok(integ.ok && integ.headline.includes("x"), integ.ok ? integ.headline : integ.error);

const det = runMatrix("analyze", [
  [1, 2],
  [3, 4],
]);
assert.ok(det.ok && det.headline.includes("−2") || (det.ok && det.headline.includes("-2")), det.ok ? det.headline : det.error);

const stats = statsReport("1, 2, 3, 4, 5");
assert.ok(stats.ok && stats.answers.some((a) => a.includes("mean = 3")), stats.ok ? stats.answers.join("|") : stats.error);

const conv = convertUnit(100, "cm", "m");
assert.ok(conv.ok && conv.headline.includes("1"), conv.ok ? conv.headline : conv.error);

const bases = baseConvert("13", 10, 2);
assert.ok(bases.ok && bases.headline === "1101", bases.ok ? bases.headline : bases.error);

const comb = combinatorics(5, 2);
assert.ok(comb.ok && comb.answers.some((a) => a.includes("C(5, 2) = 10")), comb.ok ? comb.answers.join("|") : comb.error);

const pct = percentOf(10, 200);
assert.ok(pct.ok && pct.headline === "20", pct.ok ? pct.headline : pct.error);

assert.equal(preprocess("2xy"), "2*x*y");
assert.equal(preprocess("sin 30"), "sin(30)");
assert.ok(preprocess("ln(e)").includes("log("));

console.log("math checks passed");
console.log("linear", linear);
console.log("quad", quad);
console.log("trig", trig);
console.log("sqrt", sq);
console.log("abs", abs);
console.log("system", system);
console.log("cubic", cubic);
console.log("diff", d.ok && d.headline);
console.log("int", integ.ok && integ.headline);
