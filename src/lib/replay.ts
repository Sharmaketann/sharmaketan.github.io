// Single-instrument fixture. The last message arrives late, so arrival order
// and exchange time disagree about the current price.
export const SAMPLE = [
  { time: "09:15:01", price: 101 },
  { time: "09:15:03", price: 104 },
  { time: "09:15:02", price: 102 },
] as const;

export function replay(byTime: boolean) {
  let latest: (typeof SAMPLE)[number] = SAMPLE[0];
  return SAMPLE.map((tick) => {
    const ignored = byTime && tick.time < latest.time;
    if (!ignored) latest = tick;
    return { ...tick, ignored, displayed: latest.price };
  });
}
