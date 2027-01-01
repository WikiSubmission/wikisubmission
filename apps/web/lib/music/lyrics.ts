/** A part of a track's lyrics: what it is called, where a line in brackets names it, and its words. */
export interface LyricsPart {
  name: string | null;
  words: string;
}

/** A line that only names the part beneath it, "[Chorus]", and is not sung. */
const NAMED = /^\s*\[\s*([^[\]]*[^[\]\s])\s*\]\s*$/u;

/**
 * Lyrics in the parts their bracketed lines name, as the apps' `Track.lyricsParts` splits them.
 * Words before the first name, or lyrics that name nothing, are a part without one.
 */
export function lyricsParts(lyrics: string): LyricsPart[] {
  const parts: { name: string | null; lines: string[] }[] = [{ name: null, lines: [] }];
  for (const line of lyrics.split(/\r?\n/)) {
    const name = NAMED.exec(line)?.[1];
    if (name) parts.push({ name, lines: [] });
    else parts.at(-1)?.lines.push(line);
  }
  return parts
    .map(({ name, lines }) => ({ name, words: lines.join("\n").trim() }))
    .filter((p) => p.name || p.words);
}
