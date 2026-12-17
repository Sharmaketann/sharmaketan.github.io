"use client";

import { useCareerDate } from "@/components/career-clock";
import { THEME } from "@/data/theme";
import { label, heldLabel, tearsheet } from "@/data/career";

/**
 * The headline block, shaped like a fund factsheet rather than a CV.
 *
 * It replaced "200+ APIs integrated / 13+ insurers connected", which are
 * activity metrics — the equivalent of quoting how many trades you placed.
 *
 * Every duration comes from the same career data as the Journey page.
 */
export function Tearsheet() {
  const now = useCareerDate();

  const s = tearsheet(now);

  const rows: { k: string; v: string; tone?: "up" | "down" }[] = [
    { k: "Since", v: label(s.inception) },
    { k: "Experience", v: heldLabel(s.totalMonths) },
    {
      k: "Current position",
      v: s.open ? `${s.open.symbol} · ${heldLabel(s.openMonths)}` : "—",
      tone: "up",
    },
    { k: "Longest role", v: `${s.longest.symbol} · ${heldLabel(s.longestMonths)}` },
    { k: "Sectors", v: String(s.sectors) },
  ];

  return (
    <div className="border-y border-gray-100 dark:border-zinc-800 py-4">
      <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-gray-400 dark:text-gray-600 mb-3">
        Tearsheet
      </p>
      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-3">
        {rows.map((r) => (
          <div key={r.k}>
            <dd
              className="font-mono text-[13px] tabular-nums leading-tight"
              style={{
                color:
                  r.tone === "up" ? THEME.up : r.tone === "down" ? THEME.down : undefined,
              }}
            >
              {r.v}
            </dd>
            <dt className="text-[10px] text-gray-400 dark:text-gray-500 tracking-wide mt-0.5">
              {r.k}
            </dt>
          </div>
        ))}
      </dl>
    </div>
  );
}
