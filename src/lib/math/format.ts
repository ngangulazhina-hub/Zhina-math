export function snap(n: number): number {
  if (!Number.isFinite(n)) return n;
  if (Math.abs(n) < 1e-10) return 0;
  const rounded = Number(n.toPrecision(12));
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return "undefined";
  const x = snap(n);
  if (x === 0) return "0";
  const abs = Math.abs(x);
  if (abs >= 1e10 || abs < 1e-6) {
    return x
      .toExponential(6)
      .replace(/\.?0+e/, "e")
      .replace("e+", "e");
  }
  return String(x);
}

/** Continued-fraction approximation. Returns null when no small denominator fits. */
export function nearFraction(
  n: number,
  maxDen = 1000,
): { num: number; den: number } | null {
  if (!Number.isFinite(n)) return null;
  const sign = n < 0 ? -1 : 1;
  const target = Math.abs(n);
  if (Math.abs(target - Math.round(target)) < 1e-9) {
    return { num: sign * Math.round(target), den: 1 };
  }
  let a = Math.floor(target);
  let h0 = 0;
  let h1 = 1;
  let k0 = 1;
  let k1 = 0;
  let b = target;
  for (let i = 0; i < 40; i++) {
    a = Math.floor(b);
    const h2 = a * h1 + h0;
    const k2 = a * k1 + k0;
    if (k2 > maxDen) break;
    h0 = h1;
    h1 = h2;
    k0 = k1;
    k1 = k2;
    if (k1 !== 0 && Math.abs(h1 / k1 - target) < 1e-9) {
      return { num: sign * h1, den: k1 };
    }
    const diff = b - a;
    if (diff < 1e-12) break;
    b = 1 / diff;
  }
  if (k1 > 0 && Math.abs(h1 / k1 - target) < 1e-8) return { num: sign * h1, den: k1 };
  return null;
}

export function formatFraction(num: number, den: number): string {
  if (den < 0) {
    num = -num;
    den = -den;
  }
  if (den === 1) return formatNumber(num);
  const sign = num < 0 ? "−" : "";
  return `${sign}${formatNumber(Math.abs(num))}/${formatNumber(den)}`;
}

export function formatNumberRich(n: number): string {
  if (!Number.isFinite(n)) return "undefined";
  const x = snap(n);
  const frac = nearFraction(x, 1000);
  if (!frac) return formatNumber(x);
  if (frac.den === 1) return formatNumber(frac.num);
  if (frac.den <= 100) return formatFraction(frac.num, frac.den);
  return formatNumber(x);
}

export function formatComplex(re: number, im: number): string {
  const r0 = Math.abs(re) < 1e-9;
  const i0 = Math.abs(im) < 1e-9;
  if (r0 && i0) return "0";
  const imagBody = Math.abs(Math.abs(im) - 1) < 1e-9 ? "i" : `${formatNumberRich(Math.abs(im))}i`;
  if (r0) return im < 0 ? `−${imagBody}` : imagBody;
  if (i0) return formatNumberRich(re);
  if (im < 0) return `${formatNumberRich(re)} − ${imagBody}`;
  return `${formatNumberRich(re)} + ${imagBody}`;
}

export function formatMatrix(rows: number[][]): string {
  if (rows.length === 0) return "[ ]";
  const cells = rows.map((r) => r.map((v) => formatNumberRich(v)));
  const widths = cells[0].map((_, j) => Math.max(...cells.map((r) => r[j]?.length ?? 1)));
  return cells
    .map((r) => `[ ${r.map((c, j) => c.padStart(widths[j] ?? c.length)).join("  ")} ]`)
    .join("\n");
}

const SUP: Record<string, string> = {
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
};

export function superscript(n: number): string {
  const s = String(n);
  if ([...s].every((ch) => SUP[ch])) return [...s].map((ch) => SUP[ch]).join("");
  return `^(${s})`;
}
