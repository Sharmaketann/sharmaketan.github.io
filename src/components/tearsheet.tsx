"use client";

import { useCareerDate } from "@/components/career-clock";
import { label, heldLabel, tearsheet } from "@/data/career";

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
    { k: "Longest role", v: heldLabel(s.longestMonths) },
    { k: "Sectors", v: String(s.sectors) },
  ];

  return (
    <div className="border-y border-gray-100 dark:border-zinc-800 py-4">
      <p className="font-mono text-xs uppercase tracking-[0.16em] text-gray-600 dark:text-gray-300 mb-3">
        Career summary
      </p>
      <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-5 gap-y-3">
        {rows.map((r) => (
          <div key={r.k}>
            <dd
              className="font-mono text-sm tabular-nums leading-tight"
              style={{
                color:
                  r.tone === "up" ? "var(--quote-up)" : r.tone === "down" ? "var(--quote-down)" : undefined,
              }}
            >
              {r.v}
            </dd>
            <dt className="text-xs text-gray-600 dark:text-gray-300 tracking-wide mt-0.5">
              {r.k}
            </dt>
          </div>
        ))}
      </dl>
    </div>
  );
}
