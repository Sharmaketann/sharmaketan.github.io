"use client";

import { useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useCareerDate } from "./career-clock";
import { buildCareerCurve } from "@/data/career";
import { THEME } from "@/data/theme";

const W = 760;
const H = 150;
const PAD_T = 12;
const PAD_B = 16;
const PAD_X = 7;

export function CareerCurve() {
  const asOf = useCareerDate();
  const [selected, setSelected] = useState<number | null>(null);
  const { line, area, points, markers } = useMemo(() => {
    const series = buildCareerCurve(asOf);
    const max = series[series.length - 1].value || 1;
    const x = (i: number) => PAD_X + (i / Math.max(1, series.length - 1)) * (W - 2 * PAD_X);
    const y = (v: number) => PAD_T + (1 - v / max) * (H - PAD_T - PAD_B);

    const points = series.map((p, i) => ({ ...p, x: x(i), y: y(p.value) }));
    const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const area = `${line} L${points[points.length - 1].x},${H - PAD_B} L${PAD_X},${H - PAD_B} Z`;
    return { line, area, points, markers: points.filter((p) => p.roleStarts) };
  }, [asOf]);

  const last = points.length - 1;
  const end = points[last];
  const activeIndex = Math.min(selected ?? last, last);
  const active = selected === null ? null : points[activeIndex];
  const describe = (point: (typeof points)[number]) => point.position
    ? `${point.label} · ${point.position.role} · ${point.position.org}`
    : `${point.label} · Between roles`;

  function scrub(e: PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const index = Math.round(((x - PAD_X) / (W - 2 * PAD_X)) * last);
    setSelected(Math.max(0, Math.min(last, index)));
  }

  function onKeyDown(e: KeyboardEvent<SVGSVGElement>) {
    switch (e.key) {
      case "ArrowLeft":
      case "ArrowDown":
        setSelected(Math.max(0, activeIndex - 1));
        break;
      case "ArrowRight":
      case "ArrowUp":
        setSelected(Math.min(last, activeIndex + 1));
        break;
      case "Home":
        setSelected(0);
        break;
      case "End":
        setSelected(last);
        break;
      default:
        return;
    }
    e.preventDefault();
  }

  return (
    <figure className="m-0 w-full">
      <figcaption className="sr-only">
        Illustrative career timeline from {points[0].label} to {end.label}.
      </figcaption>

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-[120px] md:h-[150px] overflow-visible cursor-crosshair rounded-sm focus-visible:outline focus-visible:outline-2"
          style={{ touchAction: "pan-y" }}
          preserveAspectRatio="none"
          role="slider"
          tabIndex={0}
          aria-label="Explore career timeline by month"
          aria-valuemin={0}
          aria-valuemax={last}
          aria-valuenow={activeIndex}
          aria-valuetext={describe(points[activeIndex])}
          onKeyDown={onKeyDown}
          onBlur={() => setSelected(null)}
          onPointerDown={(e) => {
            if (e.pointerType !== "mouse") e.currentTarget.setPointerCapture(e.pointerId);
            scrub(e);
          }}
          onPointerMove={(e) => {
            if (e.pointerType === "mouse" || e.currentTarget.hasPointerCapture(e.pointerId)) scrub(e);
          }}
          onPointerLeave={(e) => { if (e.pointerType === "mouse") setSelected(null); }}
          onPointerCancel={() => setSelected(null)}
        >
          <defs>
            <linearGradient id="cc-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={THEME.accent} stopOpacity="0.22" />
              <stop offset="100%" stopColor={THEME.accent} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Horizontal grid — four levels, unobtrusive */}
          {[0.25, 0.5, 0.75, 1].map((f) => (
            <line
              key={f}
              x1="0"
              x2={W}
              y1={PAD_T + (1 - f) * (H - PAD_T - PAD_B)}
              y2={PAD_T + (1 - f) * (H - PAD_T - PAD_B)}
              stroke={THEME.grid}
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          ))}

          <path d={area} fill="url(#cc-fill)" />
          <path
            d={line}
            fill="none"
            stroke={THEME.accent}
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            className="motion-safe:[stroke-dasharray:2400] motion-safe:[animation:drawIn_2.2s_cubic-bezier(.22,.61,.36,1)_forwards]"
            style={{ ["--dash" as string]: "2400" }}
          />

          {/* Role entries */}
          {markers.map((m) => (
            <g key={m.position!.symbol}>
              <line
                x1={m.x} x2={m.x} y1={PAD_T} y2={H - PAD_B}
                stroke={THEME.grid} strokeWidth="1" vectorEffect="non-scaling-stroke"
              />
              <circle cx={m.x} cy={m.y} r="3.5" fill={THEME.accent} vectorEffect="non-scaling-stroke" />
            </g>
          ))}

          {/* Live end point */}
          <circle cx={end.x} cy={end.y} r="4" fill={THEME.up}>
            <animate attributeName="r" values="4;6.5;4" dur="2.4s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="1;.45;1" dur="2.4s" repeatCount="indefinite" />
          </circle>

          {active && (
            <>
              <line
                x1={active.x} x2={active.x} y1={PAD_T} y2={H - PAD_B}
                stroke={THEME.accent} strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke"
              />
              <circle cx={active.x} cy={active.y} r="3.5" fill={THEME.accent} vectorEffect="non-scaling-stroke" />
            </>
          )}
        </svg>

        {/* Readout sits outside the SVG so text never scales with preserveAspectRatio="none" */}
        <div className="mt-1.5 grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 font-mono text-[10px] text-gray-500 dark:text-gray-400">
          <span className="whitespace-nowrap">{points[0].label}</span>
          <span className="min-w-0 break-words text-center" style={{ color: active?.position ? THEME.accent : undefined }}>
            {active ? describe(active) : "Hover, tap or use arrow keys"}
          </span>
          <span className="whitespace-nowrap">{end.label}</span>
        </div>
      </div>
    </figure>
  );
}
