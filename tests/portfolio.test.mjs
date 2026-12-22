import assert from "node:assert/strict";
import { test } from "node:test";
import { quotePrices } from "../src/lib/quote-prices.ts";
import { buildCareerCurve, heldLabel, tearsheet } from "../src/data/career.ts";

test("quote change and percent use the same displayed prices", () => {
  assert.deepEqual(quotePrices(63579.75, 64391.6), {
    price: 63579.75, previousClose: 64391.6, change: -811.85, changePercent: -1.26,
  });
  assert.equal(quotePrices(105, 100).changePercent, 5);
  assert.equal(quotePrices(100, 100).changePercent, 0);
});

test("missing or invalid references do not invent a percentage", () => {
  assert.equal(quotePrices(100, undefined).change, null);
  assert.equal(quotePrices(100, 0).changePercent, null);
  assert.equal(quotePrices(Infinity, 100), null);
});

test("career snapshot does not omit the ongoing role from the displayed total", () => {
  assert.equal(heldLabel(tearsheet(null).totalMonths), "—");
  const dec = tearsheet(new Date(2026, 11, 17));
  assert.equal(dec.totalMonths, 56);
  assert.equal(dec.openMonths, 12);
  assert.equal(tearsheet(new Date(2027, 0, 17)).totalMonths, 57);
});


test("career curve extends past October and rolls into new months without new role data", () => {
  const december = buildCareerCurve(new Date("2026-12-31T23:59:59Z"));
  const january = buildCareerCurve(new Date("2027-01-01T00:00:00Z"));
  const april = buildCareerCurve(new Date("2027-04-10T14:00:00Z"));
  assert.equal(december[0].label, "Jul 2021");
  assert.equal(december.at(-1).label, "Dec 2026");
  assert.equal(january.at(-1).label, "Jan 2027");
  assert.equal(january.length, december.length + 1);
  assert.equal(april.at(-1).label, "Apr 2027");
  assert.equal(april.at(-1).position.symbol, "WIZZER");
  assert.equal(april.filter((point) => point.roleStarts).length, 4);
  const beforeBreak = december.find((point) => point.label === "Oct 2021");
  const duringBreak = december.find((point) => point.label === "Jun 2022");
  assert.equal(duringBreak.position, undefined);
  assert.equal(duringBreak.value, beforeBreak.value);
});

test("a simulated tick travels through both branches before reaching the screen", async () => {
  const { snapshot, price, nodes, edges } = await import("../src/lib/replay.ts");
  assert.deepEqual(new Set(edges.flatMap(e => [e.from, e.to])), new Set(nodes));
  const steps = [0, 1, 2, 3, 4].map(n => snapshot(n, false));
  assert.deepEqual(steps.map(s => s.transfers.length), [1, 2, 2, 2, 0]);
  for (const [stage, node] of ["feed", "ingest", "redis", "socket", "terminal"].entries()) {
    assert.equal(steps[stage].values[node], price(1));
    if (stage) assert.equal(steps[stage - 1].values[node], price(0));
  }
  assert.equal(steps[4].archived, steps[4].latest);
  assert.equal(snapshot(5, false).values.terminal, price(1));
});

test("a Redis outage freezes the streamed price without blocking history", async () => {
  const { snapshot, chartPoints } = await import("../src/lib/replay.ts");
  assert.deepEqual(snapshot(2, true).transfers.map(e => e.from), ["warehouse"]);
  assert.deepEqual(snapshot(3, true).transfers.map(e => e.from), ["history"]);
  const after = snapshot(9, true);
  assert.equal(after.archived, 2);
  assert.notEqual(chartPoints(after.archived), chartPoints(snapshot(8, true).archived));
  assert.equal(after.latest, 0);
  assert.match(after.values.terminal, /stale/);
});
