import {
  ArrowOutGlyph,
  BrandGlyph,
  ButtonLink,
  cn,
  focusRing,
  HStack,
  List,
  LocationGlyph,
  Pill,
  Text,
  VStack,
} from "@ws/ui";
import type { Contact, Online } from "../../lib/communities";
import { groupAnchor, PLATFORM, reachable } from "../../lib/communities/labels";
import { requestHref } from "../../lib/communities/request";

const isBrand = (p: string): p is "discord" | "whatsapp" | "facebook" | "reddit" => p in PLATFORM;

type Group = Online & { contacts: Contact[] };

/**
 * The groups online as one grouped list, a row each, as the app lists them: the way the eye
 * scans a few rooms, with nothing stretched to a neighbor's height. `city` names the community a
 * group belongs to, where the page lists more than one community's.
 */
export function OnlineList({
  groups,
  city,
}: {
  groups: Group[];
  city?: ((g: Group) => string | undefined) | undefined;
}) {
  return (
    <List as="ul" aria-label="Groups online">
      {groups.map((g) => (
        // The row's address, which the communities' search opens a group at.
        <li key={g.id} id={groupAnchor(g.id)} className="scroll-mt-hit">
          <OnlineRow group={g} city={city?.(g)} />
        </li>
      ))}
    </List>
  );
}

/**
 * A group as a row: its platform's mark, which says the platform, its name, then where it is based
 * (a community's city, loosely) as the first of its pills, outlined, before its tags, and what it is where it says. An open group's
 * row is the way in, Join at its trailing end; one by invite ends in Request to join, a message to
 * one of its people with its words written (`requestHref`), so the people themselves are not
 * listed beside it.
 */
function OnlineRow({ group: g, city }: { group: Group; city?: string | undefined }) {
  const open = g.access === "public";
  const body = (
    <>
      <Text as="span" color="tertiary" className="flex size-hit-xs shrink-0 items-center">
        {isBrand(g.platform) ? <BrandGlyph brand={g.platform} size="md" /> : null}
      </Text>
      <VStack spacing="xs" className="min-w-0 flex-1">
        {/* The name's line as tall as the mark and Join beside it, so the three share one middle. */}
        <Text as="span" font="label" className="flex min-h-hit-xs items-center">
          {/* The mark says the platform to the eye; this says it to a screen reader. */}
          <span className="sr-only">{PLATFORM[g.platform] ?? g.platform}: </span>
          {g.name}
        </Text>
        {/* Where it is based leads the tags, outlined apart from them. */}
        {city || g.tags.length ? (
          <HStack spacing="xs" wrap>
            {city ? (
              <Pill size="small" tone="outline">
                <LocationGlyph aria-hidden />
                Based in {city}
              </Pill>
            ) : null}
            {g.tags.map((t) => (
              <Pill key={t} size="small">
                {t}
              </Pill>
            ))}
          </HStack>
        ) : null}
        {g.description ? (
          <Text as="span" font="subhead" color="secondary">
            {g.description}
          </Text>
        ) : null}
      </VStack>
      {open ? (
        <Text
          as="span"
          font="label-sm"
          color="secondary"
          className="flex h-hit-xs shrink-0 items-center gap-xs"
        >
          Join
          <ArrowOutGlyph aria-hidden />
        </Text>
      ) : (
        <ButtonLink
          href={requestHref(g, g.contacts.filter(reachable))}
          target="_blank"
          rel="noreferrer"
          size="small"
          className="shrink-0"
        >
          Request to join
        </ButtonLink>
      )}
    </>
  );
  const row = "flex w-full items-start gap-sm px-md py-sm text-start";
  return open ? (
    <a href={g.url} target="_blank" rel="noreferrer" className={cn(row, "hover-wash", focusRing)}>
      {body}
    </a>
  ) : (
    <div className={row}>{body}</div>
  );
}
