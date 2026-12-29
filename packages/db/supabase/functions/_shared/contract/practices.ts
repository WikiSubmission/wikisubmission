/** The city a person chose for their practices: its name, where it is and its clock. No address. */
export interface PracticePlace {
  label: string;
  latitude: number;
  longitude: number;
  timeZone: string;
}

export const PRAYER_EVENTS = ["dawn", "sunrise", "noon", "afternoon", "sunset", "night"] as const;
export type PrayerEvent = (typeof PRAYER_EVENTS)[number];
/** The five contact prayers: every event but sunrise, which ends the dawn prayer's time. */
export const PRAYERS = ["dawn", "noon", "afternoon", "sunset", "night"] as const;
export type Prayer = (typeof PRAYERS)[number];
/** The events' names in English, as the site, the apps and notifications say them. */
export const PRAYER_LABELS: Record<PrayerEvent, string> = {
  dawn: "Dawn",
  sunrise: "Sunrise",
  noon: "Noon",
  afternoon: "Afternoon",
  sunset: "Sunset",
  night: "Night",
};
export const MAX_SCHEDULE_DAYS = 31;

/**
 * The afternoon prayer at the midpoint between noon and sunset, in place of the moment a shadow
 * stands its own length past noon's: what a few prefer, and none by default. An account keeps it
 * among its preferences and a guest's device among its settings, under this key, so the reminders
 * read it where they read the notification choices; a phone and a browser keep their own.
 */
export const MIDPOINT_PREFERENCE = "practice.midpoint";
export const CALCULATION_VERSION = "karachi-18-v2";

export interface PrayerScheduleRequest {
  latitude: number;
  longitude: number;
  timeZone: string;
  /** A Gregorian calendar date in the place's time zone, YYYY-MM-DD. */
  date: string;
  days: number;
  /** The afternoon prayer at the midpoint between noon and sunset (`MIDPOINT_PREFERENCE`). */
  midpoint: boolean;
}

export interface PrayerDay {
  date: string;
  /** UTC instants. Null means this event cannot be calculated for this place and date. */
  times: Record<PrayerEvent, string | null>;
}

export interface PrayerSchedule {
  calculationVersion: typeof CALCULATION_VERSION;
  timeZone: string;
  days: PrayerDay[];
}

/** One day of the month of fasting: the fast holds from dawn to sunset, both UTC instants. */
export interface FastingDay {
  date: string;
  dawn: string | null;
  sunset: string | null;
}

/** The month of fasting at a place, by the new moons that begin and end it. */
export interface FastingMonth {
  /** The local calendar days of the first and the last fast, YYYY-MM-DD. */
  first: string;
  last: string;
  /** The day whose sunset begins the Night of Destiny, the 27th night: the 26th fast. */
  nightOfDestiny: string;
  /** The new moons, UTC instants, that open and close the month. */
  newMoons: [string, string];
  days: FastingDay[];
}

/** The Library demonstration shared by the prayer guide and chat retrieval. */
export const CONTACT_PRAYER_RECORDING = {
  slug: "principles-of-contact-prayer-6dc89986fe7900e9",
  clips: {
    ablution: { from: 1800, to: 1990 },
    missed: { from: 189, to: 270 },
    friday: { from: 4651, to: 4863 },
    intention: { from: 2466, to: 2524 },
    opening: { from: 2524, to: 2583 },
    key: { from: 2783, to: 3249 },
    bow: { from: 3249, to: 3300 },
    stand: { from: 3300, to: 3341 },
    prostrate: { from: 3341, to: 3395 },
    sit: { from: 3405, to: 3507 },
    close: { from: 3505, to: 3545 },
  },
} as const;
