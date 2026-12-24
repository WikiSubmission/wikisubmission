import { isLive, type SiteGroup, type SiteLink } from "@ws/site";
import {
  ArrowOutGlyph,
  ChevronGlyph,
  GEOMETRY_TONES,
  Grid,
  Text,
  TileField,
  TileLink,
  VStack,
} from "@ws/ui";
import type { Cover } from "@ws/ui/covers";
import Link from "next/link";
import { TileChevron } from "./communities/tile-pills";
import { CoverImage } from "./cover-image";
import "./group-directory.css";

/**
 * A live destination with a cover takes a full row. A row link has its own section. `compact`
 * sets an index of documents: shorter tiles of the tone alone, without the pixels, the name in
 * `heading`, the chevron in the bottom trailing corner; `lg` gives a full-width page more to a
 * row on a wide desk.
 */
export function GroupDirectory({
  group,
  picture,
  compact = false,
  lg,
}: {
  group: SiteGroup;
  picture?: (link: SiteLink) => Cover | undefined;
  compact?: boolean;
  lg?: 3 | 4;
}) {
  return (
    <Grid cols={2} {...(lg ? { lg } : {})}>
      {group.links
        .filter((link) => isLive(link) && !link.row)
        .map((link, i) => {
          const art = picture?.(link);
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
              className={
                art
                  ? "directory-cover col-span-full aspect-tile flex-col md:aspect-auto md:justify-center"
                  : compact
                    ? "directory-compact flex-col justify-between gap-md"
                    : "flex aspect-tile flex-col justify-between"
              }
            >
              {art ? (
                <span className="directory-painting appearance-dark" aria-hidden>
                  <CoverImage src={art} sizes="(min-width: 48em) 54vw, 100vw" loading="eager" />
                </span>
              ) : compact ? null : (
                <TileField tone={tone} seed={seed} />
              )}
              <VStack spacing="xs" className="relative min-w-0">
                <Text
                  as="span"
                  font={art ? "hero" : compact ? "heading" : "title"}
                  className={art ? "flex items-baseline" : "text-balance"}
                >
                  {link.label}
                  {art ? <ChevronGlyph className="heading-chevron ms-xs" aria-hidden /> : null}
                  {link.external ? <ArrowOutGlyph className="ms-xs" /> : null}
                </Text>
                {/* What it holds leans back from its name, in the tile's secondary ink. */}
                {link.description ? (
                  <Text as="span" font="subhead" color="secondary" className="tile-secondary">
                    {link.description}
                  </Text>
                ) : null}
              </VStack>
              {/* An index of documents is the page's few choices: the chevron says a card opens. */}
              {compact && !link.external ? (
                <div className="relative flex justify-end">
                  <TileChevron />
                </div>
              ) : null}
            </TileLink>
          );
        })}
    </Grid>
  );
}
