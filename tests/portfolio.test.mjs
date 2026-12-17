import assert from "node:assert/strict";
import { test } from "node:test";
import { quotePrices } from "../src/lib/quote-prices.ts";
import { heldLabel, tearsheet } from "../src/data/career.ts";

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

