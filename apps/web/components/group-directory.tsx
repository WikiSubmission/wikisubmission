import { isLive, type SiteGroup, type SiteLink } from "@ws/site";
import { ArrowOutGlyph, GEOMETRY_TONES, Grid, Text, TileField, TileLink, VStack } from "@ws/ui";
import Link from "next/link";
import type { ReactNode } from "react";

/**
 * A site-map group's links as large cards, its own page's directory (Scripture, Nonprofit): each
 * live link a door in a tone of its own, the pixels drifting behind its words as the Library's
 * cards have them, with what it is beneath its name. A planned link is not
 * shown until it is live, and a `row` link has a section of the page in place of a card. `foot` sets a line at a card's foot, such as when a document was last
 * updated.
 */
export function GroupDirectory({
  group,
  foot,
}: {
  group: SiteGroup;
  foot?: (link: SiteLink) => ReactNode;
}) {
  return (
    <Grid cols={2}>
      {group.links
        .filter((link) => isLive(link) && !link.row)
        .map((link, i) => {
          const below = foot?.(link);
          const tone = GEOMETRY_TONES[i % GEOMETRY_TONES.length] ?? "indigo";
          const seed = `${group.id}-${link.href}`;
          return (
            <TileLink
              key={link.href}
              {...(link.external
                ? { href: link.href, target: "_blank", rel: "noreferrer" }
                : { as: Link, href: link.href })}
              seed={seed}
              tone={tone}
              intensity="fill"
              plain
              className="flex aspect-tile flex-col justify-between"
            >
              <TileField tone={tone} seed={seed} />
              <VStack spacing="xs" className="relative min-w-0">
                <Text as="span" font="title" className="text-balance">
                  {link.label}
                  {link.external ? <ArrowOutGlyph className="ms-xs" /> : null}
                </Text>
                {link.description ? (
                  <Text as="span" font="subhead">
                    {link.description}
                  </Text>
                ) : null}
              </VStack>
              {below ? (
                <Text as="span" font="label-sm" className="relative">
                  {below}
                </Text>
              ) : null}
            </TileLink>
          );
        })}
    </Grid>
  );
}
