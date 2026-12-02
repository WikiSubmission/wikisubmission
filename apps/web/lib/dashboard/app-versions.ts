/**
 * The platforms whose apps report their version to the account. Each app keeps its own entry in
 * the account's metadata (`app: { ios: "4.5" }`), so a version does not wait on notifications.
 */
export const APP_PLATFORMS = ["ios", "android"] as const;

export type AppPlatform = (typeof APP_PLATFORMS)[number];

/** What each platform's app is called where a version is read aloud or hovered. */
export const APP_NAMES: Record<AppPlatform, string> = { ios: "iPhone app", android: "Android app" };

export interface AppVersion {
  platform: AppPlatform;
  version: string;
}

/** The versions an account reports, in platform order. The database sends JSON, so it is checked. */
export function appVersions(value: unknown): AppVersion[] {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return [];
  const reported = value as Record<string, unknown>;
  return APP_PLATFORMS.flatMap((platform) => {
    const version = reported[platform];
    return typeof version === "string" && version.trim()
      ? [{ platform, version: version.trim() }]
      : [];
  });
}
