import { useEffect, useMemo, useRef, useState } from "react";
import { compilePlot } from "@/lib/math/engine";
import { formatNumberRich } from "@/lib/math/format";
import type { AngleMode } from "@/lib/math/types";

const W = 800;
const H = 480;
const PAD = { l: 56, r: 18, t: 18, b: 40 };

export type Frame = {
  xMin: number;
  xMax: number;
  yMin: number | null;
  yMax: number | null;
};

const STROKES = ["stroke-primary", "stroke-ink", "stroke-muted"];

function niceStep(span: number): number {
  const rough = span / 6;
  if (!(rough > 0) || !Number.isFinite(rough)) return 1;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const err = rough / pow;
  const nice = err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1;
  return nice * pow;
}

function xStep(span: number, angle: AngleMode): number {
  if (angle === "rad") {
    const pi = Math.PI;
    if (span <= 2.2 * pi) return pi / 2;
    if (span <= 8 * pi) return pi;
    if (span <= 20 * pi) return 2 * pi;
  }
  if (angle === "deg") {
    if (span <= 90) return 15;
    if (span <= 420) return 90;
    if (span <= 1000) return 180;
  }
  return niceStep(span);
}

function ticks(min: number, max: number, step: number): number[] {
  if (!(step > 0) || !(max > min)) return [];
  const start = Math.ceil((min + step * 1e-6) / step) * step;
  const out: number[] = [];
  for (let v = start; v <= max + step * 1e-4 && out.length < 18; v += step) {
    const snapped = Math.abs(v) < step * 1e-4 ? 0 : Number(v.toPrecision(10));
    out.push(snapped);
  }
  return out;
}

function piLabel(n: number): string | null {
  const halves = Math.round((n / Math.PI) * 2);
  if (Math.abs(n / Math.PI - halves / 2) > 0.02) return null;
  if (halves === 0) return "0";
  const sign = halves < 0 ? "−" : "";
  const a = Math.abs(halves);
  if (a === 1) return `${sign}π/2`;
  if (a === 2) return `${sign}π`;
  if (a % 2 === 0) return `${sign}${a / 2}π`;
  return `${sign}${a}π/2`;
}

function xLabel(n: number, angle: AngleMode): string {
  if (angle === "rad") {
    const pi = piLabel(n);
    if (pi) return pi;
  }
  return formatNumberRich(n);
}

type YRange = { yMin: number; yMax: number };

function clientToData(svg: SVGSVGElement, clientX: number, clientY: number, frame: Frame, y: YRange) {
  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const ctm = svg.getScreenCTM();
  if (!ctm) return null;
  const p = pt.matrixTransform(ctm.inverse());
  const plotW = W - PAD.l - PAD.r;
  const plotH = H - PAD.t - PAD.b;
  const nx = (p.x - PAD.l) / plotW;
  const ny = (p.y - PAD.t) / plotH;
  return {
    x: frame.xMin + nx * (frame.xMax - frame.xMin),
    y: y.yMax - ny * (y.yMax - y.yMin),
  };
}

export function GraphCard({
  expressions,
  angle,
  frame,
  onFrame,
}: {
  expressions: string[];
  angle: AngleMode;
  frame: Frame;
  onFrame: (frame: Frame) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ px: number; py: number; frame: Frame; y: YRange } | null>(null);
  const [hoverX, setHoverX] = useState<number | null>(null);

  const series = useMemo(() => {
    return expressions.map((raw) => {
      const expr = raw.trim();
      if (!expr) return { expr: "", fn: null as ((x: number) => number) | null, error: null as string | null };
      try {
        return { expr, fn: compilePlot(expr, angle), error: null };
      } catch (err) {
        return {
          expr,
          fn: null,
          error: err instanceof Error ? err.message : "Couldn't plot that.",
        };
      }
    });
  }, [expressions, angle]);

  const yRange = useMemo<YRange>(() => {
    if (frame.yMin !== null && frame.yMax !== null && frame.yMax > frame.yMin) {
      return { yMin: frame.yMin, yMax: frame.yMax };
    }
    const ys: number[] = [];
    const n = 220;
    const spanX = frame.xMax - frame.xMin;
    for (const item of series) {
      if (!item.fn || !(spanX > 0)) continue;
      for (let i = 0; i <= n; i++) {
        const y = item.fn(frame.xMin + (i / n) * spanX);
        if (Number.isFinite(y)) ys.push(y);
      }
    }
    if (ys.length === 0) return { yMin: -1, yMax: 1 };
    ys.sort((a, b) => a - b);
    let lo = ys[Math.floor((ys.length - 1) * 0.04)] ?? ys[0]!;
    let hi = ys[Math.ceil((ys.length - 1) * 0.96)] ?? ys[ys.length - 1]!;
    if (!(hi > lo)) {
      lo -= 1;
      hi += 1;
    }
    const pad = (hi - lo) * 0.14;
    return { yMin: lo - pad, yMax: hi + pad };
  }, [series, frame]);

  const geometry = useMemo(() => {
    const spanX = frame.xMax - frame.xMin;
    const spanY = yRange.yMax - yRange.yMin;
    const plotW = W - PAD.l - PAD.r;
    const plotH = H - PAD.t - PAD.b;
    const mapX = (x: number) => PAD.l + ((x - frame.xMin) / spanX) * plotW;
    const mapY = (y: number) => PAD.t + ((yRange.yMax - y) / spanY) * plotH;
    const stepX = xStep(spanX, angle);
    const stepY = niceStep(spanY);
    const paths = series.map((item) => {
      if (!item.fn || !(spanX > 0) || !(spanY > 0)) return [] as string[];
      const pieces: string[] = [];
      let d = "";
      let prev: number | null = null;
      const n = 480;
      for (let i = 0; i <= n; i++) {
        const x = frame.xMin + (i / n) * spanX;
        const y = item.fn(x);
        const jump = prev !== null && Math.abs(y - prev) > spanY * 3;
        const outside = !Number.isFinite(y) || y < yRange.yMin - spanY || y > yRange.yMax + spanY;
        if (jump || outside) {
          if (d) pieces.push(d);
          d = "";
          prev = Number.isFinite(y) ? y : null;
          continue;
        }
        const px = mapX(x).toFixed(1);
        const py = mapY(y).toFixed(1);
        d += d ? ` L${px} ${py}` : `M${px} ${py}`;
        prev = y;
      }
      if (d) pieces.push(d);
      return pieces;
    });
    return {
      mapX,
      mapY,
      xTicks: ticks(frame.xMin, frame.xMax, stepX),
      yTicks: ticks(yRange.yMin, yRange.yMax, stepY),
      paths,
      zeroX: frame.xMin < 0 && frame.xMax > 0 ? mapX(0) : null,
      zeroY: yRange.yMin < 0 && yRange.yMax > 0 ? mapY(0) : null,
    };
  }, [frame, yRange, series, angle]);

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const spanX = frame.xMax - frame.xMin;
      if (!(spanX > 0)) return;
      const point = clientToData(el, event.clientX, event.clientY, frame, yRange);
      if (!point) return;
      const factor = event.deltaY > 0 ? 1.12 : 1 / 1.12;
      onFrame({
        xMin: point.x - (point.x - frame.xMin) * factor,
        xMax: point.x + (frame.xMax - point.x) * factor,
        yMin: point.y - (point.y - yRange.yMin) * factor,
        yMax: point.y + (yRange.yMax - point.y) * factor,
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [frame, yRange, onFrame]);

  const plotW = W - PAD.l - PAD.r;
  const plotH = H - PAD.t - PAD.b;
  const hoverPx = hoverX === null ? null : geometry.mapX(hoverX);

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="h-80 w-full touch-none select-none sm:h-96"
          role="img"
          aria-label={
            series.some((item) => item.expr)
              ? `Graph of ${series
                  .filter((item) => item.expr)
                  .map((item) => item.expr)
                  .join(" and ")}`
              : "Empty graph"
          }
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { px: event.clientX, py: event.clientY, frame, y: yRange };
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
          onPointerLeave={() => {
            if (!drag.current) setHoverX(null);
          }}
          onPointerMove={(event) => {
            const svg = svgRef.current;
            if (!svg) return;
            if (drag.current) {
              const rect = svg.getBoundingClientRect();
              const dx = event.clientX - drag.current.px;
              const dy = event.clientY - drag.current.py;
              const spanX = drag.current.frame.xMax - drag.current.frame.xMin;
              const spanY = drag.current.y.yMax - drag.current.y.yMin;
              const dataDx = (-dx / rect.width) * spanX * (W / plotW);
              const dataDy = (dy / rect.height) * spanY * (H / plotH);
              onFrame({
                xMin: drag.current.frame.xMin + dataDx,
                xMax: drag.current.frame.xMax + dataDx,
                yMin: drag.current.y.yMin + dataDy,
                yMax: drag.current.y.yMax + dataDy,
              });
              return;
            }
            const point = clientToData(svg, event.clientX, event.clientY, frame, yRange);
            if (!point) return;
            if (point.x < frame.xMin || point.x > frame.xMax) setHoverX(null);
            else setHoverX(point.x);
          }}
        >
          <rect x={PAD.l} y={PAD.t} width={plotW} height={plotH} className="fill-paper" />
          {geometry.xTicks.map((tick) => (
            <line
              key={`vx${tick}`}
              x1={geometry.mapX(tick)}
              x2={geometry.mapX(tick)}
              y1={PAD.t}
              y2={PAD.t + plotH}
              className="stroke-line"
              strokeWidth="1"
            />
          ))}
          {geometry.yTicks.map((tick) => (
            <line
              key={`hy${tick}`}
              y1={geometry.mapY(tick)}
              y2={geometry.mapY(tick)}
              x1={PAD.l}
              x2={PAD.l + plotW}
              className="stroke-line"
              strokeWidth="1"
            />
          ))}
          {geometry.zeroX !== null ? (
            <line
              x1={geometry.zeroX}
              x2={geometry.zeroX}
              y1={PAD.t}
              y2={PAD.t + plotH}
              className="stroke-ink"
              strokeWidth="1.25"
            />
          ) : null}
          {geometry.zeroY !== null ? (
            <line
              y1={geometry.zeroY}
              y2={geometry.zeroY}
              x1={PAD.l}
              x2={PAD.l + plotW}
              className="stroke-ink"
              strokeWidth="1.25"
            />
          ) : null}
          <clipPath id="zhina-plot">
            <rect x={PAD.l} y={PAD.t} width={plotW} height={plotH} />
          </clipPath>
          <g clipPath="url(#zhina-plot)">
            {geometry.paths.map((pieces, index) =>
              pieces.map((d, piece) => (
                <path
                  key={`${index}-${piece}`}
                  d={d}
                  fill="none"
                  className={STROKES[index] ?? "stroke-primary"}
                  strokeWidth={index === 1 ? 2.25 : 2.5}
                  strokeDasharray={index === 2 ? "7 5" : undefined}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )),
            )}
            {hoverPx !== null ? (
              <line
                x1={hoverPx}
                x2={hoverPx}
                y1={PAD.t}
                y2={PAD.t + plotH}
                className="stroke-primary"
                strokeWidth="1"
                strokeDasharray="3 4"
              />
            ) : null}
          </g>
          {geometry.xTicks.map((tick) => (
            <text
              key={`xl${tick}`}
              x={geometry.mapX(tick)}
              y={H - 12}
              textAnchor="middle"
              className="fill-muted text-xs"
            >
              {xLabel(tick, angle)}
            </text>
          ))}
          {geometry.yTicks.map((tick) => (
            <text
              key={`yl${tick}`}
              x={PAD.l - 8}
              y={geometry.mapY(tick) + 4}
              textAnchor="end"
              className="fill-muted text-xs"
            >
              {formatNumberRich(tick)}
            </text>
          ))}
        </svg>
        {hoverX !== null ? (
          <div className="pointer-events-none absolute bottom-3 left-3 rounded-xl border border-line bg-surface px-3 py-2 text-sm">
            <p className="tabular-nums text-muted">x = {formatNumberRich(hoverX)}</p>
            {series.map((item, index) =>
              item.fn ? (
                <p key={item.expr} className="font-display text-base text-ink tabular-nums">
                  {item.expr} = {formatNumberRich(item.fn(hoverX))}
                  <span className="sr-only"> curve {index + 1}</span>
                </p>
              ) : null,
            )}
          </div>
        ) : (
          <p className="pointer-events-none absolute right-3 bottom-3 text-xs text-muted">
            Drag to move · scroll to zoom
          </p>
        )}
      </div>
      {series.some((item) => item.error) ? (
        <ul className="border-t border-line px-4 py-3 text-sm text-primary">
          {series.map((item) =>
            item.error ? (
              <li key={item.expr}>
                {item.expr}: {item.error}
              </li>
            ) : null,
          )}
        </ul>
      ) : null}
    </div>
  );
}
