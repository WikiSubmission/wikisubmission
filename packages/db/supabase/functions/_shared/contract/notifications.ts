/**
 * Notifications as the web, the notify worker and the apps share them: the streams a person
 * turns on, the devices that take them, and what a notification carries. A stream's key is a
 * stored key (`preferences.key` as `notify.<stream>`) and a wire value; rename one with every
 * caller and a migration for the rows.
 */

import type { Audience } from "./audience.ts";
import { MIDPOINT_PREFERENCE, type PrayerEvent } from "./practices.ts";

/**
 * The kinds of device: an iPhone's APNs token, an Android phone's FCM registration token, a
 * browser's Web Push subscription.
 */
export const DEVICE_KINDS = ["apns", "fcm", "web"] as const;
export type DeviceKind = (typeof DEVICE_KINDS)[number];

export type StreamGroup = "prayer" | "fasting" | "day" | "announcements" | "account";

export interface Stream {
  key: string;
  group: StreamGroup;
  title: string;
  /** What turning it on means, in one sentence. */
  description: string;
  /** On or off until the person says otherwise. */
  default: boolean;
  /** Timed for the person's city; without one it is never planned. */
  city: boolean;
  /** How late a delivery may still go out, in minutes; past it the delivery is missed. */
  window: number;
  /** Interrupts a focus mode (iOS time-sensitive, Web Push urgency high). */
  urgent: boolean;
  /** For a stream timed to the prayer schedule: the event it comes before. */
  event?: PrayerEvent;
  /**
   * Nothing produces it yet, so no setting offers it. Its stored choice is kept, and the flag
   * comes off with the producer and a delivery test.
   */
  unfinished?: true;
}

export const STREAMS = [
  {
    key: "prayer.dawn",
    group: "prayer",
    event: "dawn",
    title: "Dawn",
    description: "Before the dawn prayer.",
    default: true,
    city: true,
    window: 10,
    urgent: true,
  },
  {
    // Sunrise is not a prayer, so its key stands apart (the next prayer never names it), but it
    // sits with the prayer times and their switch.
    key: "sunrise",
    group: "prayer",
    event: "sunrise",
    title: "Sunrise",
    description: "Before sunrise, which ends the dawn prayer's time.",
    default: false,
    city: true,
    window: 10,
    urgent: true,
  },
  {
    key: "prayer.noon",
    group: "prayer",
    event: "noon",
    title: "Noon",
    description: "Before the noon prayer.",
    default: true,
    city: true,
    window: 10,
    urgent: true,
  },
  {
    key: "prayer.afternoon",
    group: "prayer",
    event: "afternoon",
    title: "Afternoon",
    description: "Before the afternoon prayer.",
    default: true,
    city: true,
    window: 10,
    urgent: true,
  },
  {
    key: "prayer.sunset",
    group: "prayer",
    event: "sunset",
    title: "Sunset",
    description: "Before the sunset prayer.",
    default: true,
    city: true,
    window: 10,
    urgent: true,
  },
  {
    key: "prayer.night",
    group: "prayer",
    event: "night",
    title: "Night",
    description: "Before the night prayer.",
    default: true,
    city: true,
    window: 10,
    urgent: true,
  },
  {
    key: "fasting.month",
    group: "fasting",
    title: "The month",
    description: "The evening before the first fast.",
    default: true,
    city: true,
    window: 120,
    urgent: false,
  },
  {
    key: "fasting.begin",
    group: "fasting",
    title: "Each fast begins",
    description: "Before dawn on each day of the month.",
    default: true,
    city: true,
    window: 15,
    urgent: true,
  },
  {
    key: "fasting.break",
    group: "fasting",
    title: "Each fast breaks",
    description: "At sunset on each day of the month.",
    default: true,
    city: true,
    window: 15,
    urgent: true,
  },
  {
    key: "fasting.destiny",
    group: "fasting",
    title: "The Night of Destiny",
    description: "At sunset as the 27th night begins.",
    default: true,
    city: true,
    window: 60,
    urgent: false,
  },
  {
    key: "day.verse",
    group: "day",
    title: "Daily verse",
    description: "The day's theme with its verse and a short overview, after dawn.",
    default: true,
    city: false,
    window: 360,
    urgent: false,
  },
  {
    key: "announcements",
    group: "announcements",
    title: "Announcements",
    description: "News of the site and the nonprofit, now and then.",
    default: true,
    city: false,
    window: 1440,
    urgent: false,
  },
  {
    key: "account",
    group: "account",
    title: "Contributions",
    description:
      "Your requests to edit and the changes you suggest, with their answers; for deciders, what waits on them.",
    default: true,
    city: false,
    window: 1440,
    urgent: false,
  },
] as const satisfies readonly Stream[];

export type StreamKey = (typeof STREAMS)[number]["key"];

export const STREAM_GROUPS: Record<StreamGroup, { title: string; description: string }> = {
  prayer: { title: "Prayer times", description: "Before each prayer, at your city's times." },
  fasting: { title: "Fasting", description: "Through the month of fasting, for your city." },
  day: { title: "The day", description: "Written for everyone each day by SubmissionAI." },
  announcements: { title: "Announcements", description: "From WikiSubmission." },
  account: {
    title: "Contributions",
    description: "What you ask to edit and suggest, and what waits for you to decide.",
  },
};

/**
 * The rows a person turns: every notification at once (the master switch), then each group whose
 * streams can be chosen one by one (prayer times, fasting), and each stream that stands alone.
 * A stream goes out only when the master switch, its group's switch and its own are all on, so
 * turning a group off and on again keeps the streams chosen inside it.
 */
export const MASTER_PREFERENCE = "notify.all";
export const SWITCHED_GROUPS = ["prayer", "fasting"] as const satisfies readonly StreamGroup[];
export const groupPreference = (group: string) => `notify.${group}` as const;

export const streamByKey = (key: string): Stream | undefined =>
  (STREAMS as readonly Stream[]).find((s) => s.key === key);

/** The stream timed to a prayer schedule's event: `prayer.dawn` for dawn, `sunrise` for sunrise. */
export const streamForEvent = (event: PrayerEvent): Stream | undefined =>
  (STREAMS as readonly Stream[]).find((s) => s.event === event);

/** Minutes before a prayer its reminder comes. Stored as `notify.prayer.lead`. */
export const PRAYER_LEADS = [0, 5, 10, 15, 30] as const;
export const DEFAULT_PRAYER_LEAD = 10;
/** Minutes before dawn that a fast's reminder comes. */
export const FAST_LEAD = 30;
/** Minutes after dawn that the day's verse comes. */
export const DAY_AFTER_DAWN = 30;

/** The preference key for a stream's switch, and for the prayer lead. */
export const streamPreference = (key: string) => `notify.${key}` as const;
export const LEAD_PREFERENCE = "notify.prayer.lead";

/**
 * The app's own sounds, a notification's in place of the system's: each id is a file the iOS app
 * bundles as `<id>.caf`. Kept as `notify.sound`; anything else, or nothing, is the system's sound.
 * A browser plays its own whatever is chosen.
 */
export const NOTIFICATION_SOUNDS = [
  { id: "brass-chime", title: "Brass chime" },
  { id: "courtyard-bell", title: "Courtyard bell" },
  { id: "gentle-daf", title: "Gentle daf" },
  { id: "lantern-bells", title: "Lantern bells" },
  { id: "oud-and-bells", title: "Oud and bells" },
  { id: "oud-reminder", title: "Oud reminder" },
] as const;
export type NotificationSound = (typeof NOTIFICATION_SOUNDS)[number]["id"];
export const SOUND_PREFERENCE = "notify.sound";

/**
 * A person's choices, as switches by stream, the lead and the sound, read from rows or a guest's
 * settings.
 */
export interface NotifySettings {
  streams: Record<string, boolean>;
  lead: number;
  /** One of `NOTIFICATION_SOUNDS`, or null for the system's. */
  sound: NotificationSound | null;
  /** The afternoon prayer at the midpoint between noon and sunset (`MIDPOINT_PREFERENCE`). */
  midpoint: boolean;
}

export function notifySettings(read: (key: string) => unknown): NotifySettings {
  const on = (key: string, fallback: boolean) => {
    const value = read(key);
    return typeof value === "boolean" ? value : fallback;
  };
  const all = on(MASTER_PREFERENCE, true);
  const streams: Record<string, boolean> = {};
  for (const s of STREAMS as readonly Stream[]) {
    const group = (SWITCHED_GROUPS as readonly string[]).includes(s.group)
      ? on(groupPreference(s.group), true)
      : true;
    streams[s.key] = all && group && on(streamPreference(s.key), s.default);
  }
  const lead = read(LEAD_PREFERENCE);
  const sound = read(SOUND_PREFERENCE);
  return {
    streams,
    lead:
      typeof lead === "number" && (PRAYER_LEADS as readonly number[]).includes(lead)
        ? lead
        : DEFAULT_PRAYER_LEAD,
    sound: NOTIFICATION_SOUNDS.find((s) => s.id === sound)?.id ?? null,
    midpoint: read(MIDPOINT_PREFERENCE) === true,
  };
}

/** What a notification carries, on every platform: words, and a path on the site to open. */
export interface NotificationPayload {
  stream: string;
  /** The delivery's key, which also collapses a repeat on the device. */
  key: string;
  title: string;
  body: string;
  /**
   * Where a tap leads: a path on wikisubmission.org or an https address, opened by the web's
   * service worker and the apps' links.
   */
  path: string | null;
  /** A call to action's words, shown as the notification's button where the platform has one. */
  action?: string;
  /** A test, sent on request; the device may say so. */
  test?: boolean;
  /** The app's sound to play, one of `NOTIFICATION_SOUNDS`; the system's without it. */
  sound?: NotificationSound;
  /**
   * The event a countdown counts to (UTC). With it, `{countdown}` in the title or body is filled as
   * the notification is sent ("10m"), so it is true however late the send.
   */
  at?: string;
  /** The body sent instead once the event is due, filled but for nothing; dropped as it is sent. */
  due?: string;
  /** The title sent instead once the event is due, where the title says it is still coming. */
  dueTitle?: string;
}

/** What a device sends when it registers or reports a change of state. */
export interface DeviceRegistration {
  /** The id and secret a device was given, when it has them. */
  id?: string;
  secret?: string;
  kind: DeviceKind;
  /** The APNs token, the FCM registration token, or the Web Push endpoint URL. */
  address: string;
  /** Web Push only: the subscription's keys. */
  keys?: { p256dh: string; auth: string };
  /** APNs only: which of Apple's services the app's build talks to. */
  environment?: "production" | "sandbox";
  /** A coarse name: "iPhone", "Android", "Safari on Mac". */
  label: string;
  appVersion?: string;
  locale?: string;
  /** The device's clock: 12 hour or 24 hour. */
  hour12?: boolean;
}

/** Hosts a Web Push endpoint may name; any other is refused, so no send reaches an arbitrary URL. */
export const WEB_PUSH_HOSTS = [
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
] as const;
export const WEB_PUSH_HOST_SUFFIXES = [".notify.windows.com", ".push.apple.com"] as const;

export function isWebPushEndpoint(address: string): boolean {
  try {
    const url = new URL(address);
    return (
      url.protocol === "https:" &&
      ((WEB_PUSH_HOSTS as readonly string[]).includes(url.hostname) ||
        WEB_PUSH_HOST_SUFFIXES.some((s) => url.hostname.endsWith(s)))
    );
  } catch {
    return false;
  }
}

/**
 * What a person may test, one a kind rather than one a stream: the next prayer (whichever comes
 * next), the next moment of the month of fasting. Each is sent as it will arrive, with how long
 * until it. The day's words join when they are written each day.
 */
/**
 * An announcement, the Announcements stream: an admin's title and body, and the page it opens.
 * Every device with Announcements on takes it; one that turns them on later takes only what was
 * published within ANNOUNCEMENT_FRESH_HOURS.
 */
export interface Announcement {
  id: string;
  title: string;
  body: string;
  /** The call to action: where it leads, a page on the site or an https address, and its words. */
  action_href: string | null;
  action_label: string | null;
  audience: Audience;
  published_at: string;
}
export const MAX_ACTION_LABEL = 30;

/**
 * A notification for one person (`notification_messages`): the database writes one as something
 * happens that concerns them (a request to decide, its answer), and the worker sends it on its
 * stream by push while fresh, and by email, each as their choices say.
 */
export interface PersonalMessage {
  id: string;
  user_id: string;
  stream: string;
  title: string;
  body: string;
  /** Where a tap leads: a page of the site. */
  path: string | null;
  created_at: string;
}
/** How long after it was written a personal message still goes out to a device or by email. */
export const MESSAGE_FRESH_HOURS = 24;
export const MAX_ACTION_HREF = 300;
/** A call to action's link: a page on the site, or an https address. */
export const ACTION_HREF = /^(\/[A-Za-z0-9/_.?=&%#-]*|https:\/\/[^\s"<>]+)$/;
export const MAX_ANNOUNCEMENT_TITLE = 60;
/** A notification's message: a lock screen shows what fits, the app's sheet all of it. */
export const MAX_ANNOUNCEMENT_BODY = 1000;
/** The heading inside an announcement's email, where it says more than the subject. */
export const MAX_EMAIL_TITLE = 80;
export const ANNOUNCEMENT_FRESH_HOURS = 6;

/**
 * What can come by email, apart from push: a separate set of switches, since email needs no
 * device's permission. Announcements are on unless a member turns them off; prayer times, fasting
 * and the day's verse (one email each morning) are off until a member turns them on. A key is a
 * stored key (`preferences.key`).
 */
export const EMAIL_STREAMS = [
  {
    key: "email.prayer",
    title: "Prayer times",
    description: "Each prayer you take, as a device would.",
    default: false,
  },
  {
    key: "email.fasting",
    title: "Fasting",
    description: "Through the month of fasting.",
    default: false,
  },
  {
    key: "email.announcements",
    title: "Announcements",
    description: "News of the site and the nonprofit, now and then.",
    default: true,
  },
  {
    key: "email.day.verse",
    title: "Daily verse",
    description: "Each morning, on your city's clock.",
    default: false,
  },
  {
    key: "email.account",
    title: "Contributions",
    description:
      "Your requests to edit and the changes you suggest, with their answers; for deciders, what waits on them.",
    default: true,
  },
] as const;
export type EmailStreamKey = (typeof EMAIL_STREAMS)[number]["key"];

/**
 * The one subject each kind of email keeps, so a mail client threads them into one conversation
 * rather than filling the inbox. Announcements are titled each by its own news.
 */
export const EMAIL_SUBJECTS = {
  prayer: "Prayer times reminder",
  fasting: "Fasting reminder",
  verse: "Daily verse",
} as const;

/** Whether a member takes an email stream: their own choice, or the stream's default. */
export function emailOn(key: EmailStreamKey, read: (key: string) => unknown): boolean {
  const value = read(key);
  if (typeof value === "boolean") return value;
  return EMAIL_STREAMS.find((s) => s.key === key)?.default ?? false;
}

/** The hour, on the member's city clock (UTC without a city), the day's words are emailed. */
export const DAY_EMAIL_HOUR = 7;

/** What a Ping sends: a random verse, or the next prayer as it will arrive (which needs a city). */
export const TESTS = [
  { key: "verse", title: "Random verse", city: false },
  { key: "prayer", title: "The next prayer", city: true },
] as const;
export const testByKey = (key: string) => TESTS.find((t) => t.key === key);

/** Tests a person may send: a few an hour, one a minute per device. */
export const TESTS_PER_HOUR = 6;

/**
 * The title and body each planned stream's notifications carry, as the code ships them. An admin
 * may set either on the dashboard (a `notification_templates` row); the worker reads the rows each
 * minute and plans again when one changes. A field in braces is filled as the worker plans, but
 * `{countdown}`, filled as the notification is sent, so it is true however late the send.
 * Announcements are written as they are sent, so they are not here.
 */
export interface Template {
  stream: StreamKey;
  title: string;
  body: string;
  /** The body sent instead when it goes out at or after its event, for a countdown. */
  due?: string;
  /** The title sent with the If due, for a title that says the event is still coming. */
  due_title?: string;
  /** Set before the title, either one, when the event falls on a Friday at the person's city. */
  friday_greeting?: string;
  /** The fields its title and body may name, without braces. */
  fields: readonly TemplateField[];
}

/** What each field is filled with, for the dashboard to say, with an example. */
export const TEMPLATE_FIELDS = {
  countdown: { means: "How long until it", example: "10m" },
  time: { means: "Its time on the city's clock", example: "5:33 AM" },
  day: { means: "The day of the month of fasting", example: "12" },
  days: { means: "The days in the month", example: "30" },
  verse: { means: "The day's verse", example: "Be patient, for God is with the patient." },
  key: { means: "The verse's reference", example: "2:153" },
  theme: { means: "The day's theme", example: "Patience in hardship" },
} as const;
export type TemplateField = keyof typeof TEMPLATE_FIELDS;

const TIMED = ["countdown", "time"] as const;
const COUNTED = ["countdown", "time", "day", "days"] as const;
const COUNTDOWN = "{countdown} left ({time})";
const DUE = "Now ({time})";

export const TEMPLATES = [
  {
    stream: "prayer.dawn",
    title: "Dawn prayer coming up",
    due_title: "Dawn prayer begins",
    body: COUNTDOWN,
    due: DUE,
    fields: TIMED,
  },
  {
    stream: "sunrise",
    title: "Sunrise coming up",
    due_title: "Sunrise begins",
    body: COUNTDOWN,
    due: DUE,
    fields: TIMED,
  },
  {
    stream: "prayer.noon",
    title: "Noon prayer coming up",
    due_title: "Noon prayer begins",
    body: COUNTDOWN,
    due: DUE,
    friday_greeting: "Happy Friday!",
    fields: TIMED,
  },
  {
    stream: "prayer.afternoon",
    title: "Afternoon prayer coming up",
    due_title: "Afternoon prayer begins",
    body: COUNTDOWN,
    due: DUE,
    fields: TIMED,
  },
  {
    stream: "prayer.sunset",
    title: "Sunset prayer coming up",
    due_title: "Sunset prayer begins",
    body: COUNTDOWN,
    due: DUE,
    fields: TIMED,
  },
  {
    stream: "prayer.night",
    title: "Night prayer coming up",
    due_title: "Night prayer begins",
    body: COUNTDOWN,
    due: DUE,
    fields: TIMED,
  },
  {
    stream: "fasting.month",
    title: "Fasting begins at dawn",
    body: COUNTDOWN,
    due: DUE,
    fields: TIMED,
  },
  {
    stream: "fasting.begin",
    title: "Day {day} of {days}: fast begins at dawn",
    body: COUNTDOWN,
    due: DUE,
    fields: COUNTED,
  },
  {
    stream: "fasting.break",
    title: "Day {day} of {days}: fast breaks at sunset",
    body: COUNTDOWN,
    due: DUE,
    fields: COUNTED,
  },
  {
    stream: "fasting.destiny",
    title: "Night of Destiny begins at sunset",
    body: COUNTDOWN,
    due: DUE,
    fields: TIMED,
  },
  {
    stream: "day.verse",
    title: "{theme}",
    body: "[{key}] {verse}",
    fields: ["verse", "key", "theme"],
  },
] as const satisfies readonly Template[];

/** A template's parts: its title, its body, and the body for a case ("If due"). */
export type TemplatePart = "title" | "due_title" | "body" | "due" | "friday_greeting";
export const TEMPLATE_PARTS: Readonly<Record<TemplatePart, { name: string; most: number }>> = {
  title: { name: "Title", most: 80 },
  body: { name: "Body", most: 200 },
  due: { name: "If due", most: 200 },
  due_title: { name: "Title if due", most: 80 },
  friday_greeting: { name: "Friday greeting", most: 40 },
};
/** An admin's parts over the defaults, by stream; a part left null is the default. */
export type TemplateRows = Readonly<Record<string, Partial<Record<TemplatePart, string | null>>>>;

/** The parts a stream has, in the order an admin reads them: those the code gives words. */
export const templateParts = (template: Template): TemplatePart[] =>
  (["title", "due_title", "body", "due", "friday_greeting"] as const).filter(
    (part) => template[part] !== undefined,
  );

/** A stream named that no template or test has: the dashboard's editor and its test sends say it. */
export const NO_SUCH_NOTIFICATION = "No such notification.";

export const templateByStream = (stream: string): Template | undefined =>
  (TEMPLATES as readonly Template[]).find((t) => t.stream === stream);

/** Why a title or body cannot be kept for a stream, or null: too long, or a field it lacks. */
export function templateProblem(stream: string, part: TemplatePart, text: string): string | null {
  const template = templateByStream(stream);
  if (!template) return NO_SUCH_NOTIFICATION;
  if (!templateParts(template).includes(part)) return "This notification has no such part.";
  const words = text.trim();
  const { name, most } = TEMPLATE_PARTS[part];
  if (words.length > most) return `${name} is ${most} characters at most.`;
  if (/\p{Cc}/u.test(words)) return `${name} is one line.`;
  // Once due there is nothing left to count.
  const dueOnly = part === "due" || part === "due_title";
  const fields = template.fields.filter((f) => !dueOnly || f !== "countdown");
  for (const [, field] of words.matchAll(/\{([^}]*)\}/g)) {
    if (!(fields as readonly string[]).includes(field ?? "")) {
      return `{${field}} is not a field here. This one may name ${fields.map((f) => `{${f}}`).join(", ")}.`;
    }
  }
  return null;
}

/**
 * A stream's title or body in force, from the rows over the defaults, with the fields given
 * filled. A field not given stays as it is, so `{countdown}` waits for `fillCountdown` at the send.
 */
export function templateText(
  stream: string,
  part: TemplatePart,
  rows: TemplateRows,
  values: Readonly<Record<string, string | number>> = {},
): string {
  const template: Template | undefined = templateByStream(stream);
  const text = rows[stream]?.[part]?.trim() || template?.[part] || "";
  return fillFields(text, values);
}

/** Fills each `{field}` given a value; the rest stay. */
export function fillFields(
  text: string,
  values: Readonly<Record<string, string | number>>,
): string {
  return text.replace(/\{([a-z]+)\}/g, (whole, field: string) =>
    field in values ? String(values[field]) : whole,
  );
}
