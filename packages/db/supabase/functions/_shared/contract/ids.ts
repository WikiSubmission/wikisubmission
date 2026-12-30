/** UUID row keys are checked before an address or form value reaches a query. */
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (value: unknown): value is string =>
  typeof value === "string" && UUID.test(value);

/**
 * A record's short code (`short_code` in the database), such as M4X7QT or, where rows run to the many
 * thousands, CMJGCJ39: as it is stored however it was typed, or null for anything else.
 */
export function codeOf(value: string) {
  const code = value.toUpperCase();
  return /^[B-DF-HJ-NP-TV-Z][2-9B-DF-HJ-NP-TV-Z]{5}(?:[2-9B-DF-HJ-NP-TV-Z]{2})?$/.test(code)
    ? code
    : null;
}

/** The column an address names a record by and its value there, or null where it names neither. */
export function namedBy(value: string) {
  if (isUuid(value)) return { by: "id", key: value.toLowerCase() } as const;
  const key = codeOf(value);
  return key ? ({ by: "code", key } as const) : null;
}
