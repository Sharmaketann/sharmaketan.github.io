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

test("replaying the same ticks with an exchange-time check prevents a stale overwrite", async () => {
  const { replay } = await import("../src/lib/replay.ts");
  assert.deepEqual(replay(false).map(t => t.displayed), [101, 104, 102]);
  assert.deepEqual(replay(true).map(t => t.displayed), [101, 104, 104]);
  assert.deepEqual(replay(true).map(t => t.ignored), [false, false, true]);
});
