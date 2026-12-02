/** The entry whose address a path is at or under, the longest first, so a tool wins over its tab. */
export function longestMatch<T extends { href: string }>(
  all: readonly T[],
  path: string,
): T | undefined {
  return [...all]
    .sort((a, b) => b.href.length - a.href.length)
    .find((t) => path === t.href || path.startsWith(`${t.href}/`));
}
