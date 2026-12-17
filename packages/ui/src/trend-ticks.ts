/** Keep each guide on a real observation. The end labels face inward, the others are centered. */
export function trendTicks(
  length: number,
  width: number,
  labelWidth: number,
  endWidth: number,
): number[] {
  if (!length) return [];
  const last = length - 1;
  if (!last || (width > 0 && width < labelWidth + endWidth)) return [last];
  if (!width || !labelWidth) return [0, last];
  const step = width / last;
  const firstInside = Math.ceil((1.5 * labelWidth) / step);
  const lastInside = last - Math.ceil((endWidth + labelWidth / 2) / step);
  const stride = Math.ceil(labelWidth / step);
  const count = Math.min(8, Math.floor((lastInside - firstInside) / stride) + 1);
  const ticks = [0];
  for (let i = 0; i < count; i++) {
    const ideal = Math.round(((i + 1) * last) / (count + 1));
    const min = Math.max(firstInside, (ticks.at(-1) ?? 0) + stride);
    const max = lastInside - (count - 1 - i) * stride;
    ticks.push(Math.min(max, Math.max(min, ideal)));
  }
  return [...ticks, last];
}

/** Keep counts integral and place the middle guide at the value it names. */
export function valueTicks(low: number, high: number) {
  if (high === low) return [low];
  if (high - low <= 1) return [low, high];
  return [low, Math.round((low + high) / 2), high];
}
