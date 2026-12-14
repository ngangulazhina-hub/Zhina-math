import { formatNumber, formatNumberRich, snap } from "./format.ts";
import { math } from "./instance.ts";
import { fail, ok, type Outcome, type Step } from "./types.ts";

export function statsReport(text: string): Outcome {
  const parts = text
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return fail("Enter numbers separated by commas or spaces.");
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isFinite(n))) return fail("Every item needs to be a plain number.");
  const n = nums.length;
  const sum = snap(nums.reduce((a, b) => a + b, 0));
  const mean = snap(sum / n);
  const sorted = [...nums].sort((a, b) => a - b);
  const median = n % 2 === 1 ? sorted[(n - 1) / 2]! : snap((sorted[n / 2 - 1]! + sorted[n / 2]!) / 2);
  const freq = new Map<number, number>();
  for (const x of nums) freq.set(x, (freq.get(x) ?? 0) + 1);
  const most = Math.max(...freq.values());
  const modes = most > 1 ? [...freq.entries()].filter(([, c]) => c === most).map(([v]) => v) : [];
  let pop = 0;
  for (const x of nums) pop += (x - mean) ** 2;
  pop = snap(pop / n);
  const sample = n > 1 ? snap((pop * n) / (n - 1)) : null;
  const min = sorted[0]!;
  const max = sorted[n - 1]!;
  const steps: Step[] = [
    { title: "Count and total", body: `There are ${n} numbers.`, expr: `sum = ${formatNumberRich(sum)}` },
    { title: "Mean", body: "The mean is the total divided by how many numbers you have.", expr: `${formatNumberRich(sum)} / ${n} = ${formatNumberRich(mean)}` },
    {
      title: "Median",
      body: n % 2 === 1 ? "Sort, then take the middle value." : "Sort, then average the two middle values.",
      expr: sorted.map((x) => formatNumberRich(x)).join(", "),
    },
    {
      title: "Spread",
      body: "Population variance divides the squared gaps by n. The sample variance divides by n − 1.",
      expr: sample === null ? `population variance = ${formatNumberRich(pop)}` : `population σ² = ${formatNumberRich(pop)},  sample s² = ${formatNumberRich(sample)}`,
    },
  ];
  const answers = [
    `n = ${n}`,
    `sum = ${formatNumberRich(sum)}`,
    `mean = ${formatNumberRich(mean)}`,
    `median = ${formatNumberRich(median)}`,
    modes.length ? `mode = ${modes.map((m) => formatNumberRich(m)).join(", ")}` : "no mode",
    `min = ${formatNumberRich(min)}`,
    `max = ${formatNumberRich(max)}`,
    `range = ${formatNumberRich(snap(max - min))}`,
    `population σ = ${formatNumberRich(Math.sqrt(pop))}`,
    sample === null ? "sample s = n/a" : `sample s = ${formatNumberRich(Math.sqrt(sample))}`,
  ];
  return ok(`mean ${formatNumberRich(mean)}`, steps, answers);
}

export const UNIT_GROUPS: { name: string; units: { id: string; label: string }[] }[] = [
  {
    name: "Length",
    units: [
      { id: "mm", label: "millimeters" },
      { id: "cm", label: "centimeters" },
      { id: "m", label: "meters" },
      { id: "km", label: "kilometers" },
      { id: "inch", label: "inches" },
      { id: "ft", label: "feet" },
      { id: "yd", label: "yards" },
      { id: "mile", label: "miles" },
    ],
  },
  {
    name: "Mass",
    units: [
      { id: "mg", label: "milligrams" },
      { id: "g", label: "grams" },
      { id: "kg", label: "kilograms" },
      { id: "oz", label: "ounces" },
      { id: "lb", label: "pounds" },
    ],
  },
  {
    name: "Temperature",
    units: [
      { id: "degC", label: "°C" },
      { id: "degF", label: "°F" },
      { id: "K", label: "kelvin" },
    ],
  },
  {
    name: "Time",
    units: [
      { id: "ms", label: "milliseconds" },
      { id: "s", label: "seconds" },
      { id: "minute", label: "minutes" },
      { id: "hour", label: "hours" },
      { id: "day", label: "days" },
    ],
  },
  {
    name: "Volume",
    units: [
      { id: "ml", label: "milliliters" },
      { id: "l", label: "liters" },
      { id: "m3", label: "cubic meters" },
      { id: "floz", label: "fluid ounces" },
      { id: "cup", label: "cups" },
      { id: "gal", label: "gallons" },
    ],
  },
  {
    name: "Speed",
    units: [
      { id: "m/s", label: "meters per second" },
      { id: "km/h", label: "kilometers per hour" },
      { id: "mph", label: "miles per hour" },
    ],
  },
  {
    name: "Angle",
    units: [
      { id: "deg", label: "degrees" },
      { id: "rad", label: "radians" },
      { id: "grad", label: "gradians" },
    ],
  },
];

export function convertUnit(value: number, from: string, to: string): Outcome {
  if (!Number.isFinite(value)) return fail("Enter a number to convert.");
  try {
    const unit = math.unit(value, from).to(to);
    const n = unit.toNumber(to) as number;
    const shown = `${formatNumber(snap(n))} ${to}`;
    const temp = from === "degC" || from === "degF" || from === "K" || to === "degC" || to === "degF" || to === "K";
    return ok(shown, [
      {
        title: "Convert",
        body: temp
          ? "Temperature scales don't share a zero, so this is more than multiplying by a factor."
          : `Change ${value} ${from} into ${to}.`,
        expr: `${value} ${from} = ${shown}`,
      },
    ], [shown]);
  } catch {
    return fail("Those units aren't in the same family.");
  }
}

const ALPHA = "0123456789abcdefghijklmnopqrstuvwxyz";

export function baseConvert(raw: string, from: number, to: number): Outcome {
  const text = raw.trim().toLowerCase().replace(/^0b/, "").replace(/^0x/, "").replace(/^0o/, "");
  if (!text) return fail("Enter a whole number.");
  const neg = text.startsWith("-");
  const digits = neg ? text.slice(1) : text;
  if (!digits || !/^[0-9a-z]+$/.test(digits)) return fail("Digits only, no decimals.");
  let n = 0n;
  for (const ch of digits) {
    const d = ALPHA.indexOf(ch);
    if (d < 0 || d >= from) return fail(`“${ch}” is not a base-${from} digit.`);
    n = n * BigInt(from) + BigInt(d);
  }
  const toDigits = (value: bigint, base: number) => {
    if (value === 0n) return { text: "0", steps: [] as string[] };
    const out: string[] = [];
    const logs: string[] = [];
    let x = value;
    const b = BigInt(base);
    while (x > 0n && logs.length < 64) {
      const rem = x % b;
      const q = x / b;
      logs.push(`${x.toString()} ÷ ${base} = ${q.toString()} remainder ${rem.toString()}`);
      out.push(ALPHA[Number(rem)] ?? "?");
      x = q;
    }
    return { text: out.reverse().join(""), steps: logs };
  };
  const main = toDigits(n, to);
  const sign = neg ? "-" : "";
  const steps: Step[] = [
    {
      title: "Read the number",
      body: `Interpret the digits in base ${from}.`,
      expr: `decimal ${sign}${n.toString()}`,
    },
  ];
  if (main.steps.length > 0 && main.steps.length <= 16) {
    steps.push({
      title: `Repeated division by ${to}`,
      body: "The remainders, read bottom to top, are the new digits.",
      expr: main.steps.join("\n"),
    });
  }
  const result = `${sign}${main.text}`;
  const extras: string[] = [];
  if (n < 2n ** 48n) {
    for (const base of [2, 8, 10, 16]) {
      extras.push(`base ${base}: ${sign}${toDigits(n, base).text}`);
    }
  }
  steps.push({ title: `Base ${to}`, body: "This is the converted value.", expr: result });
  return ok(result, steps, [result, ...extras]);
}

function bigFact(n: bigint): bigint {
  let r = 1n;
  for (let i = 2n; i <= n; i++) r *= i;
  return r;
}

function showBig(n: bigint): string {
  const s = n.toString();
  if (s.length <= 80) return s;
  return `${s.slice(0, 40)}… (${s.length} digits)`;
}

export function combinatorics(nRaw: number, rRaw: number): Outcome {
  if (!Number.isInteger(nRaw) || !Number.isInteger(rRaw)) return fail("n and r need to be whole numbers.");
  if (nRaw < 0 || rRaw < 0) return fail("n and r can't be negative.");
  if (nRaw > 500) return fail("Keep n at 500 or below.");
  const n = BigInt(nRaw);
  const r = BigInt(rRaw);
  const factN = bigFact(n);
  const steps: Step[] = [
    { title: "Factorial", body: `${nRaw}! multiplies every whole number from 1 through ${nRaw}.`, expr: showBig(factN) },
  ];
  const answers = [`${nRaw}! = ${showBig(factN)}`];
  if (rRaw <= nRaw) {
    const perm = bigFact(n) / bigFact(n - r);
    const comb = perm / bigFact(r);
    steps.push({
      title: "Permutations",
      body: `P(${nRaw}, ${rRaw}) = n! / (n − r)! counts ordered picks.`,
      expr: showBig(perm),
    });
    steps.push({
      title: "Combinations",
      body: `C(${nRaw}, ${rRaw}) = n! / (r!(n − r)!) counts unordered sets.`,
      expr: showBig(comb),
    });
    answers.push(`P(${nRaw}, ${rRaw}) = ${showBig(perm)}`, `C(${nRaw}, ${rRaw}) = ${showBig(comb)}`);
  } else {
    steps.push({ title: "r is larger than n", body: "You can't choose more items than you have, so P and C are 0.", expr: "0" });
    answers.push(`P(${nRaw}, ${rRaw}) = 0`, `C(${nRaw}, ${rRaw}) = 0`);
  }
  return ok(answers[0] ?? "", steps, answers);
}

export function percentOf(percent: number, whole: number): Outcome {
  if (!Number.isFinite(percent) || !Number.isFinite(whole)) return fail("Enter both numbers.");
  const value = snap((percent / 100) * whole);
  return ok(formatNumberRich(value), [
    { title: "Convert the percent", body: "Percent means per hundred, so divide by 100.", expr: `${formatNumberRich(percent)}% = ${formatNumberRich(percent / 100)}` },
    { title: "Multiply", body: `That fraction of ${formatNumberRich(whole)} is the result.`, expr: `${formatNumberRich(percent / 100)} × ${formatNumberRich(whole)} = ${formatNumberRich(value)}` },
  ], [formatNumberRich(value)]);
}

export function whatPercent(part: number, whole: number): Outcome {
  if (!Number.isFinite(part) || !Number.isFinite(whole)) return fail("Enter both numbers.");
  if (whole === 0) return fail("Can't divide by a whole of 0.");
  const value = snap((part / whole) * 100);
  return ok(`${formatNumberRich(value)}%`, [
    { title: "Divide", body: "Ask what fraction the part is of the whole.", expr: `${formatNumberRich(part)} / ${formatNumberRich(whole)} = ${formatNumberRich(part / whole)}` },
    { title: "Scale to a percent", body: "Multiply that fraction by 100.", expr: `${formatNumberRich(value)}%` },
  ], [`${formatNumberRich(value)}%`]);
}

export function percentChange(from: number, to: number): Outcome {
  if (!Number.isFinite(from) || !Number.isFinite(to)) return fail("Enter both numbers.");
  if (from === 0) return fail("Percent change from 0 isn't defined.");
  const value = snap(((to - from) / from) * 100);
  const word = value > 0 ? "increase" : value < 0 ? "decrease" : "no change";
  return ok(`${formatNumberRich(value)}%`, [
    { title: "Change", body: "Subtract the starting value from the new value.", expr: `${formatNumberRich(to)} − ${formatNumberRich(from)} = ${formatNumberRich(to - from)}` },
    { title: "Relative to the start", body: "Divide by the original amount and convert to a percent.", expr: `${formatNumberRich(value)}% ${word}` },
  ], [`${formatNumberRich(value)}% ${word}`]);
}

export function exactCircle(angleValue: number, mode: "deg" | "rad"): { sin: string; cos: string; tan: string } {
  const rad = mode === "deg" ? (angleValue * Math.PI) / 180 : angleValue;
  const table: { rad: number; s: string; c: string; t: string }[] = [
    { rad: 0, s: "0", c: "1", t: "0" },
    { rad: Math.PI / 6, s: "1/2", c: "√3/2", t: "√3/3" },
    { rad: Math.PI / 4, s: "√2/2", c: "√2/2", t: "1" },
    { rad: Math.PI / 3, s: "√3/2", c: "1/2", t: "√3" },
    { rad: Math.PI / 2, s: "1", c: "0", t: "undefined" },
  ];
  const tau = Math.PI * 2;
  let a = rad % tau;
  if (a < 0) a += tau;
  const quad = a > Math.PI / 2 && a <= Math.PI ? 2 : a > Math.PI && a <= (3 * Math.PI) / 2 ? 3 : a > (3 * Math.PI) / 2 ? 4 : 1;
  let ref = a;
  if (quad === 2) ref = Math.PI - a;
  else if (quad === 3) ref = a - Math.PI;
  else if (quad === 4) ref = tau - a;
  const hit = table.find((row) => Math.abs(row.rad - ref) < 1e-8);
  if (!hit) {
    const s = Math.sin(rad);
    const c = Math.cos(rad);
    const tn = Math.abs(c) < 1e-10 ? "undefined" : formatNumberRich(Math.tan(rad));
    return { sin: formatNumberRich(s), cos: formatNumberRich(c), tan: tn };
  }
  const sSign = quad === 3 || quad === 4 ? "−" : "";
  const cSign = quad === 2 || quad === 3 ? "−" : "";
  const sin = hit.s === "0" ? "0" : `${sSign}${hit.s}`;
  const cos = hit.c === "0" ? "0" : `${cSign}${hit.c}`;
  let tan = hit.t;
  if (hit.t !== "undefined" && hit.t !== "0") {
    const tNeg = (quad === 2 || quad === 4);
    tan = tNeg ? `−${hit.t}` : hit.t;
  }
  return { sin, cos, tan };
}
