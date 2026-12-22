/** A deterministic example, independent of the site's delayed market quotes. */
export const nodes = ["feed", "ingest", "redis", "warehouse", "socket", "history", "terminal"] as const;
export type NodeId = typeof nodes[number];
export type Lane = "input" | "live" | "archive";

interface Edge {
  from: NodeId;
  to: NodeId;
  lane: Lane;
  hop: number;
}

export const edges: Edge[] = [
  { from: "feed", to: "ingest", lane: "input", hop: 0 },
  { from: "ingest", to: "redis", lane: "live", hop: 1 },
  { from: "ingest", to: "warehouse", lane: "archive", hop: 1 },
  { from: "redis", to: "socket", lane: "live", hop: 2 },
  { from: "warehouse", to: "history", lane: "archive", hop: 2 },
  { from: "socket", to: "terminal", lane: "live", hop: 3 },
  { from: "history", to: "terminal", lane: "archive", hop: 3 },
];

const prices = [101.25, 101.75, 101.5, 102.5, 102, 102.75, 103.25, 102.25, 101.5, 101];
const hops = 5; // Four transfers, then hold the result for one beat.
export const price = (index: number) => "₹" + prices[index % prices.length].toFixed(2);

// Seed one cycle of earlier ticks so the terminal has a chart at startup.
export function chartPoints(last: number) {
  return prices.map((_, i) => {
    const value = prices[(last + i + 1) % prices.length];
    return `${i * 8},${20 - (value - 101) * 8}`;
  }).join(" ");
}

export function snapshot(frame: number, outage: boolean) {
  const hop = frame % hops;
  const tick = Math.floor(frame / hops) + 1;
  const at = (stage: number) => tick - Number(hop < stage);
  const latest = outage ? 0 : at(4);
  const archived = at(4);
  const values: Record<NodeId, string> = {
    feed: price(tick),
    ingest: price(at(1)),
    redis: outage ? "Offline" : price(at(2)),
    warehouse: (at(2) + prices.length) + " ticks",
    socket: outage ? "Waiting" : price(at(3)),
    history: (at(3) + prices.length) + " points",
    terminal: price(latest) + (outage ? " · stale" : ""),
  };
  const messages = [
    "A new price arrives from the exchange.",
    "Ingestion checks the tick and sends it to both stores.",
    outage ? "Redis is offline. ClickHouse still records the tick." : "Redis updates the last price. ClickHouse appends a row.",
    outage ? "The chart query still returns data. The price stream waits." : "The socket pushes a price. The API returns a chart point.",
    outage ? "The chart advances while the last streamed price stays stale." : "The terminal displays the new price and updates its chart.",
  ];
  return { hop, tick, values, archived, latest, message: messages[hop],
    transfers: edges.filter(e => e.hop === hop && !(outage && e.lane === "live" && hop > 1)),
  };
}
