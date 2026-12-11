import { appLinks } from "@ws/site/app-links";

/**
 * The statement Android reads from the site, so a link to it opens in the Android app: the app by
 * its package and the fingerprints of the keys its builds are signed with, from
 * `@ws/site/app-links`. The paths are the app's own to claim, in its manifest. With no
 * fingerprint yet, the statement is empty and every link stays in the browser. Cached for a day,
 * since it changes only with the app's signing.
 */

const STATEMENTS = appLinks.android.fingerprints.length
  ? [
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: appLinks.android.package,
          sha256_cert_fingerprints: appLinks.android.fingerprints,
        },
      },
    ]
  : [];

export function GET() {
  return Response.json(STATEMENTS, {
    headers: { "cache-control": "public, max-age=86400" },
  });
}
