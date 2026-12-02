import {
  EMAIL_STREAMS,
  groupPreference,
  MASTER_PREFERENCE,
  STREAM_GROUPS,
  STREAMS,
  type Stream,
  SWITCHED_GROUPS,
  streamPreference,
} from "@ws/db/contract";

/**
 * A person's settings, each a key the database row carries (`preferences.key`) with the default
 * the code keeps, so a row missing leaves the default in force and a new setting needs no rows
 * written. Every setting is a switch for now; a choice later is a `kind` and a value of its own.
 * The account's Email section draws the `email` group, its Notifications section the `notify`
 * group, one switch a stream, from the streams in the contract; a new group is a new entry in
 * `GROUPS`.
 */
export interface Preference {
  /** The row's key: the group, a dot, the setting. */
  key: `${PreferenceGroup}.${string}`;
  title: string;
  /** What turning it on means, in one sentence. */
  description: string;
  default: boolean;
  /** Always on: the switch shows on and closed. Notices an account cannot do without. */
  locked?: true;
}

export const GROUPS = {
  email: { title: "Email preferences" },
  notify: { title: "Notifications" },
} as const;
export type PreferenceGroup = keyof typeof GROUPS;

export const PREFERENCES: readonly Preference[] = [
  {
    key: MASTER_PREFERENCE,
    title: "Notifications",
    description: "On every device you turn them on for.",
    default: true,
  },
  ...SWITCHED_GROUPS.map(
    (g): Preference => ({
      key: groupPreference(g),
      title: STREAM_GROUPS[g].title,
      description: STREAM_GROUPS[g].description,
      default: true,
    }),
  ),
  ...(STREAMS as readonly Stream[]).map(
    (s): Preference => ({
      key: streamPreference(s.key),
      title: s.title,
      description: s.description,
      default: s.default,
    }),
  ),
  ...EMAIL_STREAMS.map(
    (s): Preference => ({
      key: s.key,
      title: s.title,
      description: s.description,
      default: s.default,
    }),
  ),
  {
    key: "email.required",
    title: "Required",
    description:
      "Critical communications about your account, security, and changes to the service.",
    default: true,
    locked: true,
  },
];

export const preferenceByKey = (key: string): Preference | undefined =>
  PREFERENCES.find((p) => p.key === key);
