# Donate

The donate page at `/donate`: Stripe's own donation pages for a contribution once or monthly, the other ways
to contribute, and the way to the records and the rules behind it.
Update this file in the same change that makes it stale.

## What it is

A contribution in US dollars, once or monthly, made on Stripe's hosted donation pages (Payment Links), which
take the amount and the payment: a card, Apple Pay, Google Pay or Link. PayPal, GoFundMe and Zelle (the tag
`wikisubmission`) are the other ways to contribute. Nothing is paid on this site.

## In the app

The iOS app takes a contribution once with Apple Pay, in the app itself, as an approved nonprofit may
(App Review Guideline 3.2.1(vi); the Candid Seal of Transparency, held at Bronze, is Apple's
approval for a US nonprofit). Apple's payment sheet returns an encrypted token; the app
sends it with the amount and the donor's email to `POST /api/donations/apple-pay`, which makes it
a Stripe card token and confirms one payment with it, receipted by Stripe to that email. Apple
takes no commission; Stripe's card fee applies. The Apple Pay transaction is both calls'
idempotency key, so a retried request charges once; a caller makes ten contributions an hour at most.
A decline, or a request Stripe refuses outright with 400 at either call (nothing charged), is a
definite refusal (402); Stripe not answering, a server error or an unconfirmed payment is
uncertain (503), which the app keeps and tries again.
The sheet's amount is chosen on a slider from $5 to $250, a tick at each step, or typed as a
custom amount from $1 to $10,000. Once the contribution is charged, the choices give way to
thanks: the amount where the slider's figure stood, marked Received, then a short receipt (the
date, and that the receipt went to the donor's email) and the line on its tax status. The amount
is the contribution's own, so one confirmed from an earlier try shows what was charged, not what
the slider says. Monthly contributions and the other ways to contribute stay on this page, linked from the app. The merchant ID
is `merchant.org.wikisubmission`, its payment processing certificate Stripe's.

## Where it lives

- `apps/web/app/donate/page.tsx`: the page, its metadata and structured data, the two Stripe
  links, the other ways to contribute, and Transparency and Bylaws as cards (`GroupDirectory`, from the
  Nonprofit group's own links).
- `apps/web/components/nonprofit-bar.tsx`: the section bar Donate shares with the legal documents.
- `packages/site/src/index.ts`: Donate follows Bylaws in Nonprofit and remains a footer call.
- `apps/web/lib/donations/apple-pay.ts` and `apps/web/app/api/donations/apple-pay/route.ts`: the
  app's Apple Pay contribution, checked and charged through Stripe's API with `STRIPE_SECRET_KEY`.

## How it works

The header titled Donate on the `lantern` backdrop, with a line on why as its lede, then one reading column: Your
contribution, Other ways to contribute, then Public records, Transparency and Bylaws as the group
pages' compact cards, each its tone alone. Under the buttons and the payment
marks, the status and EIN, the monthly statements and the line that a donation buys nothing in an
app stand as one footnote, set close. Your contribution is two buttons that open Stripe in a new tab: Contribute monthly, the
primary, and Contribute once. Other ways to contribute are rows that open PayPal and GoFundMe, each
ending on its mark beside the up-right arrow, and Zelle's tag with its mark and a button that
copies it (`CopyText`, shared with Contact's email), since Zelle is paid from a bank's app; a row that leads elsewhere ends on that arrow, in the copy button's glass (`OpenMark`). The status and
EIN stand in the footer, as on every page.

Stripe's pages carry the amounts, the receipt and, for a monthly contribution, the subscription. Apple Pay
shows there on the devices that have it, with no domain to register here. The links are edited in
the Stripe Dashboard, under Payment Links, and changed on the page when one is replaced.

## What it stores

Nothing. Stripe holds the donations, receipts, subscriptions and payment details. The web service
holds `STRIPE_SECRET_KEY` for the app's Apple Pay contributions
alone; a contribution's record is Stripe's, its source `ios-app` in its metadata.

## What it touches

The Nonprofit menu and directory, the shared section bar, the footer, the pages sitemap and the
transparency page.

## Decisions

- 2026-12-24: At the owner's request, the rows' arrows and the record cards' chevrons are the
  liquid glass the copy button is. Contact's rows, Nonprofit's cards and a vicinity's cards share
  the mark, so they changed with it.
- 2026-12-18: Records are compact cards under Public records, and the footnote's three lines are
  set as one unit.
- 2026-12-08: The app's thanks after a contribution is a section of its own, the amount and a
  short receipt, in place of a title and a sentence over an empty sheet. The site has no
  counterpart: Stripe's own page confirms a contribution made there.
