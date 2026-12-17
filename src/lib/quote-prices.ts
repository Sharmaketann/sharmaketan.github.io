function round(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor || 0;
}

/** Keep change and percentage consistent with the prices shown in the API. */
export function quotePrices(rawPrice: unknown, rawPreviousClose: unknown) {
  if (typeof rawPrice !== "number" || !Number.isFinite(rawPrice)) return null;
  const price = round(rawPrice, 4);
  const previousClose =
    typeof rawPreviousClose === "number" && Number.isFinite(rawPreviousClose)
      ? round(rawPreviousClose, 4) : null;

  return {
    price,
    previousClose,
    change: previousClose === null ? null : round(price - previousClose, 4),
    changePercent:
      previousClose === null || previousClose === 0
        ? null : round(((price - previousClose) / previousClose) * 100, 2),
  };
}
