import {
  ArrowOutGlyph,
  BrandGlyph,
  ButtonLink,
  GlobeGlyph,
  LyricsGlyph,
  MailGlyph,
  PhoneGlyph,
  Text,
} from "@ws/ui";
import type { ReactNode } from "react";
import type { Contact, Location } from "../../lib/communities";
import { phoneShown } from "../../lib/communities/phones";

const handle = (s: string) => s.replace(/^@/, "");

/**
 * A person's ways to reach them, one under another, beside their glyph on a community's page: a
 * number opens a text, never a call, behind the speech bubble (the one bubble the glyphs have,
 * which lyrics also wear); an email behind an envelope; Instagram
 * behind its mark, which stands for the name of the way. A profile elsewhere carries the arrow out.
 * Discord is said simply, "Discord: username", plain words to be selected, since a username opens
 * nothing.
 */
export function ContactWays({ contact: t }: { contact: Contact }) {
  return (
    <div className="flex flex-col">
      {t.phone ? (
        <Way
          label="Text"
          mark={<LyricsGlyph />}
          href={`sms:${t.phone.replace(/\s+/g, "")}`}
          text={phoneShown(t.phone)}
        />
      ) : null}
      {t.email ? (
        <Way label="Email" mark={<MailGlyph />} href={`mailto:${t.email}`} text={t.email} />
      ) : null}
      {t.instagram ? (
        <Way
          label="Instagram"
          mark={<BrandGlyph brand="instagram" />}
          href={`https://instagram.com/${handle(t.instagram)}`}
          text={`@${handle(t.instagram)}`}
        />
      ) : null}
      {t.discord ? (
        <Way label="Discord" mark={<BrandGlyph brand="discord" />} text={`Discord: ${t.discord}`} />
      ) : null}
    </div>
  );
}

/** A site said by its host, "masjidtucson.org", as a reader would type it. */
export const hostOf = (url: string) => {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
};

/**
 * The ways to reach a place as small glass buttons, set in the row after its Address (`MapLinks`'s
 * `after`), so the address reads first and the ways after it: its site, which leaves the site,
 * Call, which calls (a place answers a call where a person is texted), Email and Instagram. Each
 * names its way and carries its number or address for a screen reader and on hover. Nothing where
 * it has none.
 */
export function PlaceWays({
  place: l,
}: {
  place: Pick<Location, "website" | "email" | "phone" | "instagram">;
}) {
  const away = { target: "_blank", rel: "noreferrer" } as const;
  return (
    <>
      {l.website ? (
        <ButtonLink
          variant="glass"
          size="small"
          href={l.website}
          title={hostOf(l.website)}
          aria-label={`Website, ${hostOf(l.website)}`}
          {...away}
        >
          <GlobeGlyph aria-hidden />
          Website
          <ArrowOutGlyph aria-hidden />
        </ButtonLink>
      ) : null}
      {l.phone ? (
        <ButtonLink
          variant="glass"
          size="small"
          href={`tel:${l.phone.replace(/[^+\d]/g, "")}`}
          title={phoneShown(l.phone)}
          aria-label={`Call ${phoneShown(l.phone)}`}
        >
          <PhoneGlyph aria-hidden />
          Call
        </ButtonLink>
      ) : null}
      {l.email ? (
        <ButtonLink
          variant="glass"
          size="small"
          href={`mailto:${l.email}`}
          title={l.email}
          aria-label={`Email ${l.email}`}
        >
          <MailGlyph aria-hidden />
          Email
        </ButtonLink>
      ) : null}
      {l.instagram ? (
        <ButtonLink
          variant="glass"
          size="small"
          href={`https://instagram.com/${handle(l.instagram)}`}
          title={`@${handle(l.instagram)}`}
          aria-label={`Instagram, @${handle(l.instagram)}`}
          {...away}
        >
          <BrandGlyph brand="instagram" aria-hidden />
          Instagram
          <ArrowOutGlyph aria-hidden />
        </ButtonLink>
      ) : null}
    </>
  );
}

/**
 * One way: its mark, then the number or name, the whole a link where there is an address, with the
 * arrow out where it leaves the site, as wide as its words and no wider.
 */
function Way({
  label,
  mark,
  href,
  text,
}: {
  label: string;
  mark: ReactNode;
  href?: string | undefined;
  text: string;
}) {
  const inner = (
    <>
      <span aria-hidden className="way-mark">
        {mark}
      </span>
      {text.startsWith(label) ? null : <span className="sr-only">{label}</span>}
      <span className="min-w-0 truncate">{text}</span>
      {href?.startsWith("http") ? <ArrowOutGlyph aria-hidden className="shrink-0" /> : null}
    </>
  );
  return href ? (
    <Text
      as="a"
      font="subhead"
      color="accent"
      href={href}
      // Its own width in the column of ways, so the empty room beside it is no target.
      className="inline-flex min-w-0 max-w-full items-center gap-xs self-start"
      {...(href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
    >
      {inner}
    </Text>
  ) : (
    <Text
      as="span"
      font="subhead"
      className="inline-flex min-w-0 max-w-full items-center gap-xs self-start"
    >
      {inner}
    </Text>
  );
}
