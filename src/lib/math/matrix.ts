import { formatMatrix, formatNumberRich, snap } from "./format.ts";
import { complexRoots, newtonReal } from "./poly.ts";
import { fail, ok, type Outcome, type Step } from "./types.ts";

export type MatrixAction = "analyze" | "add" | "sub" | "mul" | "transpose" | "rref" | "inverse" | "eigen";

function shape(A: number[][]): string {
  return `${A.length}×${A[0]?.length ?? 0}`;
}

function isSquare(A: number[][]): boolean {
  return A.length > 0 && A.every((r) => r.length === A.length);
}

function clone(A: number[][]): number[][] {
  return A.map((r) => r.map((v) => snap(v)));
}

export function runMatrix(action: MatrixAction, A: number[][], B?: number[][]): Outcome {
  if (A.length === 0 || A.some((r) => r.length === 0)) return fail("Matrix A is empty.");
  if (A.some((r) => r.length !== A[0]!.length)) return fail("Every row of A needs the same number of entries.");
  if (B && B.some((r) => r.length !== B[0]!.length)) return fail("Every row of B needs the same number of entries.");
  if (action === "add" || action === "sub" || action === "mul") {
    if (!B) return fail("Enter matrix B as well.");
  }
  if (action === "add") return addSub(A, B!, 1);
  if (action === "sub") return addSub(A, B!, -1);
  if (action === "mul") return multiply(A, B!);
  if (action === "transpose") return transpose(A);
  if (action === "rref") return rrefOutcome(A);
  if (action === "inverse") return inverse(A);
  if (action === "eigen") return eigen(A);
  return analyze(A);
}

function addSub(A: number[][], B: number[][], sign: 1 | -1): Outcome {
  if (A.length !== B.length || A[0]!.length !== B[0]!.length) {
    return fail(`Those matrices can't be combined. A is ${shape(A)} and B is ${shape(B)}.`);
  }
  const C = A.map((row, i) => row.map((v, j) => snap(v + sign * (B[i]![j] ?? 0))));
  const word = sign === 1 ? "Add" : "Subtract";
  return ok(formatMatrix(C), [
    {
      title: `${word} entry by entry`,
      body: sign === 1 ? "Each entry of the result is the sum of the entries in that position." : "Each entry of the result is A's entry minus B's entry.",
      expr: formatMatrix(C),
    },
  ], [formatMatrix(C)]);
}

function multiply(A: number[][], B: number[][]): Outcome {
  if (A[0]!.length !== B.length) {
    return fail(`Can't multiply ${shape(A)} by ${shape(B)}. The columns of A must match the rows of B.`);
  }
  const rows = A.length;
  const cols = B[0]!.length;
  const inner = A[0]!.length;
  const C: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0));
  const steps: Step[] = [
    {
      title: "Row by column",
      body: "Entry (i, j) is the dot product of row i of A and column j of B.",
      expr: `${shape(A)} × ${shape(B)} → ${rows}×${cols}`,
    },
  ];
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      let sum = 0;
      const bits: string[] = [];
      for (let k = 0; k < inner; k++) {
        const prod = (A[i]![k] ?? 0) * (B[k]![j] ?? 0);
        sum += prod;
        bits.push(`${formatNumberRich(A[i]![k] ?? 0)}·${formatNumberRich(B[k]![j] ?? 0)}`);
      }
      C[i]![j] = snap(sum);
      if (rows <= 3 && cols <= 3) {
        steps.push({
          title: `Entry ${i + 1}, ${j + 1}`,
          body: bits.join(" + "),
          expr: formatNumberRich(C[i]![j]!),
        });
      }
    }
  }
  steps.push({ title: "Product", body: "That is A times B.", expr: formatMatrix(C) });
  return ok(formatMatrix(C), steps, [formatMatrix(C)]);
}

function transpose(A: number[][]): Outcome {
  const T = A[0]!.map((_, j) => A.map((row) => snap(row[j] ?? 0)));
  return ok(formatMatrix(T), [
    { title: "Swap rows and columns", body: "The entry that was in row i, column j moves to row j, column i.", expr: formatMatrix(T) },
  ], [formatMatrix(T)]);
}

function det2(A: number[][]): { det: number; steps: Step[] } {
  const a = A[0]![0] ?? 0;
  const b = A[0]![1] ?? 0;
  const c = A[1]![0] ?? 0;
  const d = A[1]![1] ?? 0;
  const det = snap(a * d - b * c);
  return {
    det,
    steps: [
      {
        title: "2×2 determinant",
        body: "For [[a, b], [c, d]], the determinant is ad − bc.",
        expr: `${formatNumberRich(a)}·${formatNumberRich(d)} − ${formatNumberRich(b)}·${formatNumberRich(c)} = ${formatNumberRich(det)}`,
      },
    ],
  };
}

function det3(A: number[][]): { det: number; steps: Step[] } {
  const a = A[0]![0] ?? 0;
  const b = A[0]![1] ?? 0;
  const c = A[0]![2] ?? 0;
  const d = A[1]![0] ?? 0;
  const e = A[1]![1] ?? 0;
  const f = A[1]![2] ?? 0;
  const g = A[2]![0] ?? 0;
  const h = A[2]![1] ?? 0;
  const i = A[2]![2] ?? 0;
  const m1 = snap(e * i - f * h);
  const m2 = snap(d * i - f * g);
  const m3 = snap(d * h - e * g);
  const det = snap(a * m1 - b * m2 + c * m3);
  return {
    det,
    steps: [
      {
        title: "Expand along the first row",
        body: "Each entry is multiplied by the determinant of the 2×2 minor left behind, with signs + − +.",
        expr: `a(${formatNumberRich(e)}·${formatNumberRich(i)} − ${formatNumberRich(f)}·${formatNumberRich(h)}) − b(${formatNumberRich(d)}·${formatNumberRich(i)} − ${formatNumberRich(f)}·${formatNumberRich(g)}) + c(${formatNumberRich(d)}·${formatNumberRich(h)} − ${formatNumberRich(e)}·${formatNumberRich(g)})`,
      },
      {
        title: "Minors",
        body: "Compute the three 2×2 determinants.",
        expr: `${formatNumberRich(m1)},  ${formatNumberRich(m2)},  ${formatNumberRich(m3)}`,
      },
      {
        title: "Combine",
        body: "Multiply by the first row and the alternating signs.",
        expr: `${formatNumberRich(a)}·${formatNumberRich(m1)} − ${formatNumberRich(b)}·${formatNumberRich(m2)} + ${formatNumberRich(c)}·${formatNumberRich(m3)} = ${formatNumberRich(det)}`,
      },
    ],
  };
}

function detGaussian(A: number[][]): { det: number; steps: Step[] } {
  const m = clone(A);
  const n = m.length;
  const steps: Step[] = [{ title: "Gaussian elimination", body: "The determinant is the product of the pivots, with a minus for each row swap.", expr: formatMatrix(m) }];
  let det = 1;
  let sign = 1;
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let i = col + 1; i < n; i++) if (Math.abs(m[i]![col] ?? 0) > Math.abs(m[piv]![col] ?? 0)) piv = i;
    if (Math.abs(m[piv]![col] ?? 0) < 1e-10) {
      steps.push({ title: "Zero pivot", body: "A column has no pivot, so the determinant is 0.", expr: "det = 0" });
      return { det: 0, steps };
    }
    if (piv !== col) {
      const tmp = m[piv]!;
      m[piv] = m[col]!;
      m[col] = tmp;
      sign *= -1;
      steps.push({ title: "Swap rows", body: `Swap R${col + 1} and R${piv + 1}. Each swap flips the sign of the determinant.`, expr: formatMatrix(m) });
    }
    const pv = m[col]![col] ?? 1;
    det = snap(det * pv);
    for (let i = col + 1; i < n; i++) {
      const f = (m[i]![col] ?? 0) / pv;
      if (Math.abs(f) < 1e-12) continue;
      for (let j = col; j < n; j++) m[i]![j] = snap((m[i]![j] ?? 0) - f * (m[col]![j] ?? 0));
    }
    steps.push({ title: "Eliminate below the pivot", body: `Pivot ${formatNumberRich(pv)} in column ${col + 1}.`, expr: formatMatrix(m) });
  }
  det = snap(det * sign);
  steps.push({ title: "Product of pivots", body: sign < 0 ? "Multiply the diagonal, then apply the swap sign." : "Multiply the diagonal entries.", expr: `det = ${formatNumberRich(det)}` });
  return { det, steps };
}

function determinant(A: number[][]): { det: number; steps: Step[] } {
  if (!isSquare(A)) return { det: NaN, steps: [] };
  if (A.length === 1) return { det: snap(A[0]![0] ?? 0), steps: [{ title: "1×1 determinant", body: "A single entry is its own determinant.", expr: formatNumberRich(A[0]![0] ?? 0) }] };
  if (A.length === 2) return det2(A);
  if (A.length === 3) return det3(A);
  return detGaussian(A);
}

function rrefMatrix(A: number[][]): { m: number[][]; steps: Step[] } {
  const m = clone(A);
  const steps: Step[] = [{ title: "Start", body: "Row-reduce to reduced row echelon form.", expr: formatMatrix(m) }];
  const R = m.length;
  const C = m[0]!.length;
  let row = 0;
  for (let col = 0; col < C && row < R; col++) {
    let piv = row;
    for (let i = row + 1; i < R; i++) if (Math.abs(m[i]![col] ?? 0) > Math.abs(m[piv]![col] ?? 0)) piv = i;
    if (Math.abs(m[piv]![col] ?? 0) < 1e-10) continue;
    if (piv !== row) {
      const tmp = m[piv]!;
      m[piv] = m[row]!;
      m[row] = tmp;
      steps.push({ title: "Swap rows", body: `Swap R${row + 1} with R${piv + 1}.`, expr: formatMatrix(m) });
    }
    const pv = m[row]![col] ?? 1;
    if (Math.abs(pv - 1) > 1e-10) {
      for (let j = col; j < C; j++) m[row]![j] = snap((m[row]![j] ?? 0) / pv);
      steps.push({ title: "Scale", body: `Divide R${row + 1} by ${formatNumberRich(pv)}.`, expr: formatMatrix(m) });
    }
    for (let i = 0; i < R; i++) {
      if (i === row) continue;
      const f = m[i]![col] ?? 0;
      if (Math.abs(f) < 1e-10) continue;
      for (let j = col; j < C; j++) m[i]![j] = snap((m[i]![j] ?? 0) - f * (m[row]![j] ?? 0));
      steps.push({
        title: "Clear",
        body: f > 0 ? `R${i + 1} = R${i + 1} − ${formatNumberRich(f)}·R${row + 1}` : `R${i + 1} = R${i + 1} + ${formatNumberRich(-f)}·R${row + 1}`,
        expr: formatMatrix(m),
      });
    }
    row++;
  }
  return { m, steps };
}

function rrefOutcome(A: number[][]): Outcome {
  const { m, steps } = rrefMatrix(A);
  return ok(formatMatrix(m), steps, [formatMatrix(m)]);
}

function inverse(A: number[][]): Outcome {
  if (!isSquare(A)) return fail("Only square matrices have an inverse.");
  if (A.length === 2) {
    const d = det2(A);
    if (Math.abs(d.det) < 1e-10) {
      return ok("No inverse", [...d.steps, { title: "Singular", body: "The determinant is 0, so this matrix has no inverse." }], ["no inverse"]);
    }
    const a = A[0]![0] ?? 0;
    const b = A[0]![1] ?? 0;
    const c = A[1]![0] ?? 0;
    const dd = A[1]![1] ?? 0;
    const inv = [
      [snap(dd / d.det), snap(-b / d.det)],
      [snap(-c / d.det), snap(a / d.det)],
    ];
    return ok(formatMatrix(inv), [
      ...d.steps,
      {
        title: "Swap and change signs",
        body: "Swap the diagonal entries, and change the sign of the off-diagonal entries.",
        expr: formatMatrix([
          [dd, -b],
          [-c, a],
        ]),
      },
      {
        title: "Divide by the determinant",
        body: `Multiply every entry by 1 / ${formatNumberRich(d.det)}.`,
        expr: formatMatrix(inv),
      },
    ], [formatMatrix(inv)]);
  }
  const d = determinant(A);
  if (Math.abs(d.det) < 1e-9) {
    return ok("No inverse", [...d.steps, { title: "Singular", body: "The determinant is 0, so there is no inverse." }], ["no inverse"]);
  }
  const n = A.length;
  const aug = A.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  const { m, steps } = rrefMatrix(aug);
  const left = m.map((r) => r.slice(0, n));
  const right = m.map((r) => r.slice(n));
  const identity = left.every((r, i) => r.every((v, j) => Math.abs(v - (i === j ? 1 : 0)) < 1e-6));
  if (!identity) return ok("No inverse", [...d.steps, ...steps], ["no inverse"]);
  return ok(formatMatrix(right), [
    ...d.steps,
    { title: "Augment with the identity", body: "Row-reduce [A | I]. The right half becomes A⁻¹.", expr: formatMatrix(aug) },
    ...steps,
    { title: "Inverse", body: "The right half of the reduced matrix is the inverse.", expr: formatMatrix(right) },
  ], [formatMatrix(right)]);
}

function eigen(A: number[][]): Outcome {
  if (!isSquare(A) || (A.length !== 2 && A.length !== 3)) {
    return fail("Eigenvalues are worked out for 2×2 and 3×3 matrices.");
  }
  if (A.length === 2) {
    const a = A[0]![0] ?? 0;
    const b = A[0]![1] ?? 0;
    const c = A[1]![0] ?? 0;
    const d = A[1]![1] ?? 0;
    const tr = snap(a + d);
    const det = snap(a * d - b * c);
    const coeffs = [det, -tr, 1];
    const steps: Step[] = [
      {
        title: "Characteristic polynomial",
        body: "Solve det(A − λI) = 0, which for 2×2 is λ² − (trace)λ + det = 0.",
        expr: `λ² − ${formatNumberRich(tr)}λ + ${formatNumberRich(det)} = 0`,
      },
    ];
    return finishEigen(coeffs, steps);
  }
  const tr = snap((A[0]![0] ?? 0) + (A[1]![1] ?? 0) + (A[2]![2] ?? 0));
  const m01 = snap((A[0]![0] ?? 0) * (A[1]![1] ?? 0) - (A[0]![1] ?? 0) * (A[1]![0] ?? 0));
  const m02 = snap((A[0]![0] ?? 0) * (A[2]![2] ?? 0) - (A[0]![2] ?? 0) * (A[2]![0] ?? 0));
  const m12 = snap((A[1]![1] ?? 0) * (A[2]![2] ?? 0) - (A[1]![2] ?? 0) * (A[2]![1] ?? 0));
  const det = det3(A).det;
  const sigma = snap(m01 + m02 + m12);
  const coeffs = [-det, sigma, -tr, 1];
  const steps: Step[] = [
    {
      title: "Characteristic polynomial",
      body: "For a 3×3 matrix, λ³ − (trace)λ² + (sum of principal 2×2 minors)λ − det = 0.",
      expr: `λ³ − ${formatNumberRich(tr)}λ² + ${formatNumberRich(sigma)}λ − ${formatNumberRich(det)} = 0`,
    },
  ];
  return finishEigen(coeffs, steps);
}

function finishEigen(coeffsLow: number[], steps: Step[]): Outcome {
  const roots = complexRoots(coeffsLow);
  const answers: string[] = [];
  for (const r of roots) {
    if (Math.abs(r.im) < 1e-6) {
      const x = newtonReal(coeffsLow, r.re);
      const label = formatNumberRich(x);
      if (!answers.includes(`λ = ${label}`)) answers.push(`λ = ${label}`);
    } else {
      const label = formatValueComplex(snap(r.re), snap(r.im));
      if (!answers.includes(`λ = ${label}`)) answers.push(`λ = ${label}`);
    }
  }
  steps.push({ title: "Roots", body: "The eigenvalues are the roots of that polynomial.", expr: answers.join("\n") });
  return ok(answers.join("   ·   "), steps, answers);
}

function formatValueComplex(re: number, im: number): string {
  if (Math.abs(im) < 1e-9) return formatNumberRich(re);
  const body = Math.abs(Math.abs(im) - 1) < 1e-8 ? "i" : `${formatNumberRich(Math.abs(im))}i`;
  if (Math.abs(re) < 1e-9) return im < 0 ? `−${body}` : body;
  return im < 0 ? `${formatNumberRich(re)} − ${body}` : `${formatNumberRich(re)} + ${body}`;
}

function traceOf(A: number[][]): number {
  let t = 0;
  for (let i = 0; i < A.length && i < (A[0]?.length ?? 0); i++) t += A[i]![i] ?? 0;
  return snap(t);
}

function analyze(A: number[][]): Outcome {
  const steps: Step[] = [
    { title: "Matrix", body: `${shape(A)} matrix.`, expr: formatMatrix(A) },
    { title: "Trace", body: "Add the main diagonal.", expr: formatNumberRich(traceOf(A)) },
  ];
  const answers = [`trace = ${formatNumberRich(traceOf(A))}`];
  if (isSquare(A)) {
    const d = determinant(A);
    steps.push(...d.steps);
    answers.unshift(`det = ${formatNumberRich(d.det)}`);
  }
  const reduced = rrefMatrix(A);
  const rank = reduced.m.filter((r) => r.some((v) => Math.abs(v) > 1e-8)).length;
  steps.push({ title: "Rank", body: "Rank is the number of nonzero rows after row reduction.", expr: `rank = ${rank}\n${formatMatrix(reduced.m)}` });
  answers.push(`rank = ${rank}`);
  const headline = answers.join("   ·   ");
  return ok(headline, steps, answers);
}
