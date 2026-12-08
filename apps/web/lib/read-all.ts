/** The most rows the API answers one read with (`max_rows` in the stack's config). */
const PAGE = 1000;

/**
 * Every row of a read, a page at a time, for a read whose rows can outgrow one answer: a count
 * the dashboard makes itself, a long conversation's messages. The read must carry a stable order
 * (its key), or a row can fall between two pages. Throws the read's own error.
 */
export async function readAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}
