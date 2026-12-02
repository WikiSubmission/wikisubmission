import type { PracticePlace } from "@ws/db/contract";

/** The Kaaba, which the prayer faces. */
export const KAABA = { latitude: 21.4225241, longitude: 39.8261818 } as const;

/**
 * How the direction is worked out, as the iOS app offers it (`Qibla.swift`): the old app's flat
 * reckoning for North America, or the great circle everywhere else.
 */
export type QiblaMethod = "north_america" | "worldwide";

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Degrees clockwise from north toward the Kaaba, from a point, by a method. */
export function qiblaBearing(latitude: number, longitude: number, method: QiblaMethod): number {
  if (method === "north_america")
    return Math.abs(
      (Math.atan2(KAABA.longitude - longitude, KAABA.latitude - latitude) * 180) / Math.PI,
    );
  const lat = radians(latitude);
  const deltaLon = radians(KAABA.longitude) - radians(longitude);
  const y = Math.sin(deltaLon);
  const x = Math.cos(lat) * Math.tan(radians(KAABA.latitude)) - Math.sin(lat) * Math.cos(deltaLon);
  return ((((Math.atan2(y, x) * 180) / Math.PI) % 360) + 360) % 360;
}

/** The old app's bounds for North America and the land near it. */
export const inNorthAmerica = (latitude: number, longitude: number) =>
  latitude >= 5 && latitude <= 83 && longitude >= -170 && longitude <= -50;

/** The methods as the choice is offered, Worldwide first: it is the way for most of the world. */
export const QIBLA_METHODS = [
  "worldwide",
  "north_america",
] as const satisfies readonly QiblaMethod[];

export const isQiblaMethod = (value: unknown): value is QiblaMethod =>
  (QIBLA_METHODS as readonly unknown[]).includes(value);

/**
 * The method the person picked, else the one the place's region takes: North America's there,
 * worldwide elsewhere, as the app's `Qibla.method` decides, so both show the same degrees.
 */
export function qiblaMethod(
  place: Pick<PracticePlace, "latitude" | "longitude">,
  chosen?: unknown,
): QiblaMethod {
  if (isQiblaMethod(chosen)) return chosen;
  return inNorthAmerica(place.latitude, place.longitude) ? "north_america" : "worldwide";
}

/** A place's direction by the method picked, or by its region's where none is. */
export function qiblaFor(
  place: Pick<PracticePlace, "latitude" | "longitude">,
  chosen?: unknown,
): number {
  return qiblaBearing(place.latitude, place.longitude, qiblaMethod(place, chosen));
}

/** The eight points of the compass, as the app names a bearing: "E" for 98 degrees. */
export function compassPoint(degrees: number): string {
  const points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;
  return points[Math.floor((degrees + 22.5) / 45) & 7] as string;
}

/** The smaller angle between where a device points and the qibla, 0 to 180. */
export function qiblaOff(heading: number, qibla: number): number {
  const d = Math.abs(heading - qibla) % 360;
  return Math.min(d, 360 - d);
}

/** Which way to turn: a heading clockwise of the qibla turns left, as the app has it. */
export function qiblaTurn(heading: number, qibla: number): "left" | "right" | null {
  const offset = (((heading - qibla) % 360) + 360) % 360;
  if (offset === 0) return null;
  return offset < 180 ? "left" : "right";
}
