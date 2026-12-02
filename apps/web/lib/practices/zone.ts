import "server-only";

import { find, setCache } from "geo-tz";

// The time zone comes from geo-tz's boundaries on disk, not a second paid call (the Maps key is
// not allowed the Time Zone API). Its geometry is read when needed rather than kept for every city.
// A route that calls this lists the data in next.config's outputFileTracingIncludes.
setCache({ store: { get: () => undefined, set: () => {} } });

/** The time zone at a point, as "America/Denver"; null where geo-tz finds none. */
export const zoneAt = (latitude: number, longitude: number): string | null =>
  find(latitude, longitude)[0] ?? null;
