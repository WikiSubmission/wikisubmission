/** Last verse at or above the reading line, keeping the first verse while the cover is in view. */
export function versePosition(count: number, passed: (index: number) => boolean, previous = -1) {
  let lo = 0;
  let hi = count - 1;
  // Most frames stay on the same verse. Check its boundaries before searching after a jump.
  if (previous >= 0 && previous < count) {
    if (previous > 0 && !passed(previous)) hi = previous - 1;
    else if (previous === hi || !passed(previous + 1)) return previous;
    else lo = previous + 1;
  }
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (passed(mid)) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
