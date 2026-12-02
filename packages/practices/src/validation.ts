import { MAX_SCHEDULE_DAYS, type PracticePlace, type PrayerScheduleRequest } from "@ws/db/contract";

const record = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Choose a city.");
  return value as Record<string, unknown>;
};

export function coordinates(latitude: unknown, longitude: unknown) {
  if (typeof latitude !== "number" || !Number.isFinite(latitude) || Math.abs(latitude) > 90)
    throw new Error("Latitude must be between -90 and 90.");
  if (typeof longitude !== "number" || !Number.isFinite(longitude) || Math.abs(longitude) > 180)
    throw new Error("Longitude must be between -180 and 180.");
  return { latitude, longitude };
}

export function timeZone(value: unknown): string {
  if (typeof value !== "string" || !value || value.length > 100)
    throw new Error("Choose a valid time zone.");
  try {
    // Validated, then kept as given: the runtime may resolve a name to an older one (V8 reads
    // Asia/Kolkata as Asia/Calcutta), and the app keeps the modern name.
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    throw new Error("Choose a valid time zone.");
  }
}

/** A city as kept in the browser or on the account: a name of at most 160 characters, no controls. */
export function practicePlace(value: unknown): PracticePlace {
  const place = record(value);
  const label = typeof place.label === "string" ? place.label.trim() : "";
  if (
    !label ||
    label.length > 160 ||
    Array.from(label).some(
      (character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
    )
  )
    throw new Error("Name the city in at most 160 characters.");
  return {
    label,
    ...coordinates(place.latitude, place.longitude),
    timeZone: timeZone(place.timeZone),
  };
}

/** Calendar validation is independent of the machine's time zone. */
export function calendarDate(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    throw new Error("Choose a date in YYYY-MM-DD format.");
  const date = new Date(`${value}T12:00:00Z`);
  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value ||
    Number(value.slice(0, 4)) < 2000 ||
    Number(value.slice(0, 4)) > 2100
  )
    throw new Error("Choose a valid date between 2000 and 2100.");
  return value;
}

export function scheduleRequest(value: unknown): PrayerScheduleRequest {
  const request = record(value);
  const days = request.days ?? 1;
  if (typeof days !== "number" || !Number.isInteger(days) || days < 1 || days > MAX_SCHEDULE_DAYS)
    throw new Error(`Choose between 1 and ${MAX_SCHEDULE_DAYS} days.`);
  const date = calendarDate(request.date);
  calendarDate(addCalendarDays(date, days - 1));
  const midpoint = request.midpoint ?? false;
  if (typeof midpoint !== "boolean")
    throw new Error("Say whether the afternoon is at the midpoint.");
  return {
    ...coordinates(request.latitude, request.longitude),
    timeZone: timeZone(request.timeZone),
    date,
    days,
    midpoint,
  };
}

export function addCalendarDays(date: string, days: number): string {
  const result = new Date(`${date}T12:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

/** Whole days from one calendar date to another. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000);
}

/** The day at the chosen place, including when the device is on another continent. */
export function dateAt(instant: Date, zone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const get = (type: string) => parts.find((part) => part.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
