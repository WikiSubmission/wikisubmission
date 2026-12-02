/**
 * An address as Google formats it on one line ("15235 Burbank Blvd, Sherman Oaks, CA 91411,
 * USA") set line by line, as a postal address reads: the street, then the locality with its
 * region and postcode ("Sherman Oaks, CA 91411"), then the country. An address that does not
 * split so (too few parts) stays one line.
 */
export function addressLines(address: string): string[] {
  const parts = address
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 3) return address.trim() ? [address.trim()] : [];
  // The country is the last part where it carries no number; a postcode there means none is given.
  const last = parts.at(-1) ?? "";
  const country = /\d/.test(last) ? "" : last;
  const body = country ? parts.slice(0, -1) : parts;
  if (body.length < 2) return [address.trim()];
  // A region and postcode ("CA 91411", "NSW 2000") belong on the line of the city before them.
  const region = body.at(-1) ?? "";
  const joined = /^[A-Z]{2,3}(\s+[A-Z0-9][A-Z0-9 -]*)?$/.test(region);
  const locality = joined ? `${body.at(-2)}, ${region}` : region;
  const street = body.slice(0, joined ? -2 : -1).join(", ");
  return [street, locality, country].filter(Boolean);
}

/** What a location is called: the first line of its address, the whole where it does not split. */
export const addressHead = (address: string): string => addressLines(address)[0] ?? "";

/**
 * What a location is called: its address's first line. Its label is no longer asked for or
 * shown; it stands only for a location with no address yet.
 */
export const locationName = (l: { name: string; address: string }): string =>
  addressHead(l.address) || l.name;
