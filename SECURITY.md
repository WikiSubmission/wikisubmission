# Security

## Reporting

Email **security@wikisubmission.org** with what you found, how to reproduce it, and how we can
reach you. Please do not open a public issue for a vulnerability. We answer within a week and
will tell you when it is fixed.

We run no bounty program. We will credit you when the fix ships, unless you would rather we did
not.

## What is in scope

What this repository builds and runs:

- the website at `wikisubmission.org`. `www.wikisubmission.org` and `web.wikisubmission.org`
  redirect there, but still serve the association file, the app's API paths and the email
  unsubscribe link themselves;
- the iOS app, WikiSubmission on the App Store;
- the Android app, WikiSubmission on Google Play;
- the Supabase stack at `api.wikisubmission.org`: the database, Auth, Storage and its API;
- the AI service at `ai.wikisubmission.org`;
- the notifications worker, `notify`, which sends reminders to browsers and phones, and the
  announcements email;
- the scheduled services, `cron-suggest` (the suggestion shelves) and `cron-index` (the AI
  library's indexer).

Out of scope: reports generated only by an automated scanner with no working proof, social
engineering of our people, and denial of service.

## What we already know

- The Quran text, its translations, footnotes, and the appendices are public reference data.
  Reading them without an account is the point, not a finding.
- The publishable Supabase key is public by design. Row-level security decides access; if you
  can read or write something that key should not reach, that is a finding worth reporting.

## Handling secrets in this repository

Keep local credentials in the ignored `.env` at the root. If you discover a credential in a
commit, report it privately so it can be revoked or rotated. CI scans new commits for secrets.
Use sample data for fixtures, screenshots, and logs attached to issues or pull requests.
