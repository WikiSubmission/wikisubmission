import { site } from "@ws/site";
import { PlatformBadgeFace, platformBadge } from "./platform-badge";

/** The Android app's page in Google Play. */
export function AndroidButton() {
  return (
    <a
      href={site.playStore}
      target="_blank"
      rel="noreferrer"
      aria-label="Get the Android app on Google Play"
      className={platformBadge}
    >
      <PlatformBadgeFace brand="android" name="Android" note="Google Play" />
    </a>
  );
}
