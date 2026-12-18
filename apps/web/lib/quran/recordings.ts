type Rows = readonly { chapter_number: number; verses: readonly number[] }[];

/** Share a lookup between a reciter change and play. A failed read says nothing about a verse. */
export function recordings(read: (id: string) => Promise<Rows>) {
  let last: { id: string; until: number; rows: Promise<Rows | null> } | undefined;
  return (id: string) => {
    if (last?.id === id && Date.now() < last.until) return last.rows;
    const rows = read(id).catch(() => {
      if (last?.rows === rows) last = undefined;
      return null;
    });
    last = { id, until: Date.now() + 60_000, rows };
    return rows;
  };
}

export function missing(rows: Rows | null, place: { chapter: number; verse: number }) {
  return (
    rows !== null &&
    !rows.some((r) => r.chapter_number === place.chapter && r.verses.includes(place.verse))
  );
}
