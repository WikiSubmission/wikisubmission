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
import type { ReactNode } from "react";
import { CoverImage } from "./cover-image";
import "./group-directory.css";

/**
 * A live destination with a cover takes a full row. A row link has its own section. `compact`
 * sets an index of documents: shorter tiles, the name in `heading`, the foot in `caption`; `lg`
 * gives a full-width page more to a row on a wide desk.
 */
export function GroupDirectory({
  group,
  foot,
  picture,
  compact = false,
  lg,
}: {
  group: SiteGroup;
  picture?: (link: SiteLink) => Cover | undefined;
  foot?: (link: SiteLink) => ReactNode;
  compact?: boolean;
  lg?: 3 | 4;
}) {
  return (
    <Grid cols={2} {...(lg ? { lg } : {})}>
      {group.links
        .filter((link) => isLive(link) && !link.row)
        .map((link, i) => {
          const art = picture?.(link);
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
                  <CoverImage src={art} sizes="(min-width: 48em) 50vw, 100vw" loading="eager" />
                </span>
              ) : (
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
                {link.description ? (
                  <Text as="span" font="subhead">
                    {link.description}
                  </Text>
                ) : null}
              </VStack>
              {below ? (
                <Text as="span" font={compact ? "caption" : "label-sm"} className="relative">
                  {below}
                </Text>
              ) : null}
            </TileLink>
          );
        })}
    </Grid>
  );
}
