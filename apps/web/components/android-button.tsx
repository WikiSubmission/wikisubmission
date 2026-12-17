import { site } from "@ws/site";
import { PlatformBadgeFace, platformBadge } from "./platform-badge";

/** The Android app's page in Google Play, still said to be coming soon. */
export function AndroidButton() {
  return (
    <a
      href={site.playStore}
      target="_blank"
      rel="noreferrer"
      aria-label="Android, coming soon to Google Play"
      className={platformBadge}
    >
      <PlatformBadgeFace brand="android" name="Android" note="Coming soon" />
    </a>
  );
}
