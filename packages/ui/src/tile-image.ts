// The two layers of a photo share a request, including its CORS mode. Keep the photographer's
// crop and quality, and leave signed and explicitly sized crops alone.
const WIDTHS = [400, 640, 864, 1280, 1920] as const;

export function tileImage(src: string) {
  if (
    !src.startsWith("https://images.unsplash.com/") &&
    !src.startsWith("https://plus.unsplash.com/")
  )
    return { src };
  const url = new URL(src);
  const params = url.searchParams;
  if (["s", "h", "dpr", "rect"].some((key) => params.has(key))) return { src };
  const limit = Number(params.get("w") ?? WIDTHS.at(-1));
  if (!Number.isSafeInteger(limit) || limit <= WIDTHS[0]) return { src };
  const candidates = WIDTHS.filter((width) => width < limit).map((width) => {
    params.set("w", String(width));
    return `${url.href} ${width}w`;
  });
  candidates.push(`${src} ${limit}w`);
  return {
    src,
    srcSet: candidates.join(", "),
    sizes: "auto, (min-width: 75rem) 26rem, (min-width: 48rem) 36vw, 90vw",
    crossOrigin: "anonymous" as const,
  };
}
