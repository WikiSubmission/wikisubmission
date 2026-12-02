// Literals for the SQL files the offline runs leave for pnpm db prod:run: the writer's content
// edits and the Library's imports. Every value goes through `lit`, so a quote in a title cannot
// end its string.

/** A SQL string literal. */
export const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;
export const jsonLit = (v: unknown) => `${lit(JSON.stringify(v))}::jsonb`;
export const arrayLit = (xs: string[]) =>
  xs.length ? `array[${xs.map(lit).join(", ")}]::text[]` : `'{}'::text[]`;
