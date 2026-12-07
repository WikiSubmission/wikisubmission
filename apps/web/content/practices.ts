import { compassPoint } from "@ws/practices";

/** A city look-up's answers, where Any place, a shared look-up and the city dialog say them. */

/** Nothing goes by the words given, or what does is in no time zone. */
export const NO_CITY = "No city by that name. Add its country.";

/** No city kept yet, where the profile and the home page's prayers ask for one. */
export const NO_CITY_YET = {
  line: "No city yet. Add one for prayer and fasting times.",
  action: "Choose a city",
};

/** The look-up itself failed: the service did not answer, or refused. */
export const CITY_SEARCH_FAILED = "City search did not answer. Try again.";

/**
 * The afternoon prayer at the midpoint between noon and sunset (`MIDPOINT_PREFERENCE`), as the
 * prayer times' card, its sheet and the line under the city say it. The app says it the same.
 */
export const MIDPOINT = {
  card: "Afternoon prayer",
  off: "Standard method",
  on: "Midpoint method",
  title: "Midpoint method",
  how: "The afternoon prayer usually begins once a shadow has grown its own length past noon. The midpoint method begins it halfway between noon and sunset instead.",
  /** What it changes in practice, as the app's third point says it. */
  difference:
    "Most days it comes up to half an hour sooner. Far from the equator, winter days can bring it later.",
  turnOn: "Use the midpoint method",
  turnOff: "Use the standard method",
  using: "Using midpoint method for afternoon",
} as const;

/**
 * The phone's or the browser's location as the city (`locateHere`), as the city dialog, the city
 * card and the app say it: the way to it, and why it found nothing.
 */
export const LOCATION = {
  use: "Use my location",
  useLive: "use live location",
  manual: "Manually set. Update anytime you move or",
  /** "From your location, updated today." */
  from: (when: string) => `From your location, ${when}.`,
  off: "Location is off for this site. Allow it in your browser's settings.",
  unfound: "Your location could not be found. Try again.",
  unavailable: "This browser cannot share its location.",
  /** A place found where no city is named. */
  unnamed: "Your location",
} as const;

/** Each point of the compass in words. */
const POINT_NAMES: Record<string, string> = {
  N: "North",
  NE: "Northeast",
  E: "East",
  SE: "Southeast",
  S: "South",
  SW: "Southwest",
  W: "West",
  NW: "Northwest",
};

/** Prayer direction, its sheet and its compass, in the app's words (`Qibla.swift`). */
export const QIBLA = {
  title: "Prayer direction",
  methods: { worldwide: "Worldwide", north_america: "North America" },
  /**
   * "98° East", the Practices card, a place's row and the sheet's heading: the bearing and the way it points in words,
   * as the app's card says it (`Qibla.direction`).
   */
  short: (degrees: number) => `${Math.floor(degrees)}° ${POINT_NAMES[compassPoint(degrees)]}`,
  start: "Start the compass",
  finding: "Finding north",
  facing: "Facing the Kaaba",
  close: "Close",
  far: "Keep turning",
  /** "Turn left, 40° off". */
  turn: (way: "left" | "right", off: number) => `Turn ${way}, ${off}° off`,
  heading: (degrees: number) => `Heading ${degrees}°`,
  noCompass: "This device has no compass.",
  denied:
    "The compass is off for this site. Allow motion and orientation in your browser's settings.",
} as const;

/** The prayers' notifications on Practices, in the app's words (`PrayerNotificationsCard`). */
export const PRAYER_NOTIFICATIONS = {
  title: "Prayer times by email",
  /** The prayers' emails off. */
  off: "Off",
  paused: "All notifications are paused.",
  resume: "Resume",
  manage: "Manage notifications",
  remindMe: "Remind me",
  /** The way to a notification on the phone, which the app sends and the web does not. */
  app: "For notifications on your phone,",
  getApp: "get the app",
  /** The lead as the choice names it: "10 minutes before", "At the time". */
  lead: (minutes: number) => (minutes === 0 ? "At the time" : `${minutes} minutes before`),
} as const;

/** Any place, its card and its sheet, in the app's words (`AnyPlaceSheet`). */
export const ANY_PLACE = {
  title: "Any place",
  card: "Prayer times anywhere, without keeping it as your city.",
  field: "Any city",
  placeholder: "Cairo, Egypt",
  /** Before a look-up, what the sheet is for. */
  empty: "Prayer times for any city, without changing yours.",
  /** "Denver could not be found." */
  unfound: (words: string) => `${words} could not be found.`,
  looking: "Looking up the city",
  use: "Use as your city",
  kept: "Kept as your city",
  yours: "Your city",
} as const;
