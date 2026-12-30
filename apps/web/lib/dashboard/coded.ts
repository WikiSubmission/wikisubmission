/** What an address needs of a record: its short code. */
export type Coded = { code: string };

/** A record just made, of which only the id is known: its address goes on to its code (`namedById`). */
export const justMade = (id: string): Coded => ({ code: id });
