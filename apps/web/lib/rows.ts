import "server-only";

/** What each read asks for: `max_rows` in `config.toml`. */
const PAGE = 1000;

/**
 * Every row of a read, a page at a time, past the API's row cap. A `.limit()` above the cap is
 * cut to it silently, so a table that filters in the browser would go on missing rows without
 * saying so. The read must order by something stable (a key last), so pages never overlap.
 *
 * The walk does not assume the cap is `PAGE`: production's PostgREST may cap lower. Each page
 * starts where the rows so far end, and the walk stops on an empty page or one shorter than a page
 * before it. A short first page might be the cap itself, so it costs one more request to be sure.
 */
export async function everyRow<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  what: string,
): Promise<T[]> {
  const out: T[] = [];
  let widest = 0;
  for (;;) {
    const { data, error } = await page(out.length, out.length + PAGE - 1);
    if (error) throw new Error(`${what}: ${error.message}`);
    const rows = data ?? [];
    out.push(...rows);
    if (!rows.length || rows.length < widest) return out;
    widest = rows.length;
  }
}
