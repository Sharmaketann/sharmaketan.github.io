"use client";

import { useEffect, useRef, useState } from "react";
import { INSTRUMENTS } from "@/data/instruments";

/**
 * Ticker tape across the top of the page.
 *
 * These are real delayed quotes from /api/v1/quotes, not a random walk. Which
 * means the component has to handle the things real data does and fake data
 * never did: the first paint happens before any fetch resolves, the request
 * can fail, and the payload can be stale.
 *
 * It renders symbol names immediately with no price, fills them in on arrival,
 * and labels the state honestly in the corner — "delayed", "stale" or "offline".
 * It does not fall back to invented numbers.
 */

interface Quote {
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  price: number;
  change: number | null;
  changePercent: number | null;
}

type Feed = "loading" | "delayed" | "stale" | "offline";

const REFRESH_MS = 60_000;

function fmt(n: number, currency: string) {
  const dp = n < 10 ? 2 : n < 1000 ? 1 : 0;
  return n.toLocaleString(currency === "INR" ? "en-IN" : "en-US", {
    minimumFractionDigits: dp,
    maximumFractionDigits: dp,
  });
}

function Row({ q, prev }: { q: Quote; prev?: number }) {
  const up = (q.changePercent ?? 0) >= 0;
  const colour = up ? "var(--quote-up)" : "var(--quote-down)";
  const moved = prev !== undefined && prev !== q.price;

  return (
    <span
      className="inline-flex items-baseline gap-1.5 px-4 whitespace-nowrap"
      title={`${q.name} · ${q.exchange} · ${q.currency}`}
    >
      <span className="font-mono text-xs tracking-wide text-gray-700 dark:text-gray-300">
        {q.symbol}
      </span>
      <span
        className="font-mono text-xs tabular-nums transition-colors duration-500"
        style={{ color: moved ? colour : undefined }}
      >
        {fmt(q.price, q.currency)}
      </span>
      {q.changePercent !== null && (
        <span className="font-mono text-xs tabular-nums" style={{ color: colour }}>
          {up ? "▲" : "▼"} {Math.abs(q.changePercent).toFixed(2)}%
        </span>
      )}
    </span>
  );
}

/** Symbols only, shown until the first payload lands. */
function Skeleton() {
  return (
    <>
      {INSTRUMENTS.map((i) => (
        <span key={i.symbol} className="inline-flex items-baseline gap-1.5 px-4 whitespace-nowrap">
          <span className="font-mono text-xs tracking-wide text-gray-400 dark:text-gray-600">
            {i.symbol}
          </span>
          <span className="font-mono text-xs text-gray-300 dark:text-zinc-700">----</span>
        </span>
      ))}
    </>
  );
}

export function TickerTape() {
  const [quotes, setQuotes] = useState<Quote[] | null>(null);
  const [feed, setFeed] = useState<Feed>("loading");
  const [paused, setPaused] = useState(false);
  const prices = useRef<Record<string, number>>({});

  useEffect(() => {
    let alive = true;

    const load = async () => {
      try {
        const res = await fetch("/api/v1/quotes", { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const body = await res.json();
        if (!alive) return;
        if (!Array.isArray(body.data) || !body.data.length) throw new Error("No quotes");

        setQuotes((old) => {
          if (old) for (const q of old) prices.current[q.symbol] = q.price;
          return body.data as Quote[];
        });
        setFeed(body.meta?.stale ? "stale" : "delayed");
      } catch {
        if (alive) setFeed((f) => (f === "delayed" || f === "stale" ? "stale" : "offline"));
      }
    };

    load();
    const id = setInterval(load, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  const badge =
    feed === "delayed"
      ? { text: "delayed", colour: "var(--ink-accent)" }
      : feed === "stale"
        ? { text: "stale", colour: "var(--ink-accent)" }
        : feed === "offline"
          ? { text: "offline", colour: "var(--quote-down)" }
          : { text: "···", colour: "#8b95a3" };

  return (
    <div
      className="relative w-full overflow-hidden border-y border-gray-100 dark:border-zinc-800/80 bg-gray-50/60 dark:bg-zinc-900/40"
      aria-label="Delayed market quotes"
      role="region"
    >
      <div
        className="flex py-2 w-max motion-safe:animate-tape"
        style={{ animationPlayState: paused ? "paused" : "running" }}
      >
        {[0, 1].map((copy) => (
          <div key={copy} className="flex shrink-0" aria-hidden={copy === 1}>
            {quotes
              ? quotes.map((q) => (
                  <Row key={`${copy}-${q.symbol}`} q={q} prev={prices.current[q.symbol]} />
                ))
              : <Skeleton />}
          </div>
        ))}
      </div>

      <div className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-white dark:from-zinc-950 to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-28 bg-white dark:bg-[#10171c]" />

      <button type="button" aria-label={paused ? "Resume ticker" : "Pause ticker"}
        className="absolute right-[72px] inset-y-0 w-10 text-xs focus-visible:-outline-offset-2 text-slate-700 dark:text-slate-200 motion-reduce:hidden"
        onClick={() => setPaused(!paused)}>
        {paused ? "▶" : "Ⅱ"}
      </button>
      <a
        href="/api/v1/quotes"
        target="_blank"
        rel="noopener noreferrer"
        className="absolute right-0 inset-y-0 inline-flex w-[72px] items-center justify-center gap-1 font-mono text-[10px] uppercase tracking-wider focus-visible:-outline-offset-2 hover:underline"
        style={{ color: badge.colour }}
        title="Delayed quotes from my own API — click to see the raw JSON"
      >
        <span className="inline-block h-1 w-1 rounded-full" style={{ backgroundColor: badge.colour }} />
        {badge.text}
      </a>
    </div>
  );
}
