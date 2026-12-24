/*
 * What a book is set with beside its text: the faces as the typesetter takes them, and the hash
 * that names an edition by everything it was made from.
 */

/** The faces' weights kept as WOFF, by the package that holds them, in the order they are handed over. */
export const FACES = [
  ["noto-naskh-arabic", "arabic", [400, 700]],
  ["noto-nastaliq-urdu", "arabic", [400, 700]],
  ["noto-serif-bengali", "bengali", [400, 700]],
  ["noto-serif-tamil", "tamil", [400, 700]],
  ["inter", "latin", [400, 500, 600]],
] as const;

/** A table's bytes, unpacked where the file keeps them packed. */
async function inflated(packed: Uint8Array<ArrayBuffer>) {
  const open = new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(open).arrayBuffer());
}

/**
 * A WOFF file as the TrueType or OpenType file it wraps. The typesetter reads only those, and
 * the faces the repository holds (@fontsource) come as WOFF.
 */
export async function woffToSfnt(woff: Uint8Array<ArrayBuffer>) {
  const from = new DataView(woff.buffer, woff.byteOffset, woff.byteLength);
  if (from.getUint32(0) !== 0x774f4646) throw new Error("not a WOFF file");
  const count = from.getUint16(12);
  const tables = await Promise.all(
    Array.from({ length: count }, async (_, i) => {
      const at = 44 + i * 20;
      const offset = from.getUint32(at + 4);
      const packed = from.getUint32(at + 8);
      const length = from.getUint32(at + 12);
      const raw = woff.subarray(offset, offset + packed);
      return {
        tag: from.getUint32(at),
        sum: from.getUint32(at + 16),
        data: packed < length ? await inflated(raw) : raw,
      };
    }),
  );
  const pow = 2 ** Math.floor(Math.log2(count));
  const start = 12 + count * 16;
  // Tables start on four-byte boundaries.
  const padded = (n: number) => n + ((4 - (n % 4)) % 4);
  const sfnt = new Uint8Array(start + tables.reduce((n, t) => n + padded(t.data.length), 0));
  const to = new DataView(sfnt.buffer);
  to.setUint32(0, from.getUint32(4));
  to.setUint16(4, count);
  to.setUint16(6, pow * 16);
  to.setUint16(8, Math.log2(pow));
  to.setUint16(10, count * 16 - pow * 16);
  let offset = start;
  tables.forEach((t, i) => {
    const at = 12 + i * 16;
    to.setUint32(at, t.tag);
    to.setUint32(at + 4, t.sum);
    to.setUint32(at + 8, offset);
    to.setUint32(at + 12, t.data.length);
    sfnt.set(t.data, offset);
    offset += padded(t.data.length);
  });
  return sfnt;
}

export async function sha256(content: Uint8Array<ArrayBuffer> | string) {
  const bytes = typeof content === "string" ? new TextEncoder().encode(content) : content;
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * What an edition is built from, as one hash: its text, titles and credits, and everything else
 * that decides how a page comes out (the typesetter's version, the template, the mark, the faces),
 * so a change to any of them builds it again and a book built by the command or on the dashboard
 * from the same things is the same edition.
 */
export async function builtFrom({
  typesetter,
  tags = false,
  template,
  mark,
  fonts,
  book,
}: {
  typesetter: string;
  tags?: boolean;
  template: Uint8Array<ArrayBuffer>;
  mark: Uint8Array<ArrayBuffer>;
  fonts: readonly Uint8Array<ArrayBuffer>[];
  book: unknown;
}) {
  const setWith = await sha256(
    JSON.stringify({
      typesetter,
      tags,
      template: await sha256(template),
      mark: await sha256(mark),
      fonts: await Promise.all(fonts.map(sha256)),
    }),
  );
  return sha256(`${setWith}${JSON.stringify(book)}`);
}
