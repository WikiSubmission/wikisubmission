import {
  calls,
  isLive,
  liveGroups,
  OVERVIEW,
  type SiteGroup,
  type SiteLink,
  site,
  socials,
} from "@ws/site";
import {
  ArrowOutGlyph,
  BrandGlyph,
  ButtonLink,
  cn,
  Disclosure,
  focusRing,
  GiftGlyph,
  HStack,
  NavLink,
  Shell,
  Text,
  VStack,
} from "@ws/ui";
import black from "@ws/ui/assets/badges/uptimerobot-black.svg";
import white from "@ws/ui/assets/badges/uptimerobot-white.svg";
import Image from "next/image";
import { AppButtons } from "./app-store-badge";
import { Mark } from "./mark";
import { FooterDownloads } from "./site-footer";

/* A 32 row on a phone so each link is a comfortable target; from the narrow breakpoint the text sets the height. */
const navLink = "min-h-hit-sm md:min-h-0";

function FooterLink({ link }: { link: SiteLink }) {
  return (
    <NavLink
      href={link.href}
      className={navLink}
      {...(link.external ? { target: "_blank", rel: "noreferrer" } : {})}
    >
      {link.label}
    </NavLink>
  );
}

/**
 * A group as the navbar names it: its bar link where it has one (Communities), else its name,
 * leading to its own page where it has one (Scripture, Nonprofit), with its live links beneath
 * (Communities' Physical and Online).
 */
const titleOf = (g: SiteGroup) =>
  g.bar ? { label: g.bar.label, href: g.bar.href } : { label: g.label, href: g.home };
const linksOf = (g: SiteGroup) => g.links;

function Links({ group }: { group: SiteGroup }) {
  const links = linksOf(group);
  return links.length ? (
    <ul className="flex flex-col md:gap-xs">
      {links.map((l) => (
        <li key={l.href}>
          <FooterLink link={l} />
        </li>
      ))}
    </ul>
  ) : null;
}

/**
 * The mark beside the wordmark, the one-sentence description, then the asks as buttons, each
 * neutral: the footer sits on every page, so none may be that page's one primary action.
 */
function Identity() {
  return (
    <VStack width="reading">
      <HStack>
        <Mark size={44} />
        <Text as="p" font="title">
          {site.name}
        </Text>
      </HStack>
      <Text>{site.description}</Text>
      <HStack wrap className="pt-xs">
        {calls.filter(isLive).map((c) =>
          c.external ? (
            <ButtonLink key={c.href} href={c.href} target="_blank" rel="noreferrer">
              {c.label}
              <ArrowOutGlyph />
            </ButtonLink>
          ) : (
            // A call within the site moves through the router, as every other link here does.
            <ButtonLink key={c.href} href={c.href}>
              {c.href === site.donate ? <GiftGlyph aria-hidden /> : null}
              {c.label}
            </ButtonLink>
          ),
        )}
      </HStack>
    </VStack>
  );
}

/** The app buttons and the social marks, in the ink, each a 44 target. */
function Places() {
  return (
    <VStack alignment="leading" className="lg:items-end">
      <FooterDownloads>
        <AppButtons />
      </FooterDownloads>
      <ul className="flex items-center" aria-label="Elsewhere">
        {socials.map((s) => (
          <li key={s.id}>
            <NavLink
              as="a"
              href={s.href}
              target="_blank"
              rel="noreferrer"
              aria-label={s.label}
              font="caption"
              color="secondary"
              className={cn("flex size-hit items-center justify-center rounded-control", focusRing)}
            >
              <BrandGlyph brand={s.id} />
            </NavLink>
          </li>
        ))}
      </ul>
    </VStack>
  );
}

/**
 * Who we are, the ask to donate as a button, the site map, and the uptime monitor's credit, all
 * from the one definition in `@ws/site`. On a phone each site map group is a disclosure so the
 * footer stays short. Footer links are navigation and take the navbar's treatment, not the inline link's.
 */
export function Footer() {
  return (
    <footer>
      <Shell>
        <div className="grid gap-md pt-section-sm lg:grid-cols-[1fr_auto] lg:items-start lg:gap-xl">
          <Identity />
          <Places />
        </div>
        <div className="mt-md flex flex-col divide-y divide-hairline-1 md:hidden">
          {liveGroups.map((g) => {
            const title = titleOf(g);
            // A group with no links under its title is that title's link, with nothing to unfold.
            if (!linksOf(g).length && title.href)
              return (
                <NavLink
                  key={g.id}
                  href={title.href}
                  font="label-sm"
                  color="primary"
                  className={cn("flex min-h-hit items-center", focusRing)}
                >
                  {title.label}
                </NavLink>
              );
            return (
              <Disclosure
                key={g.id}
                summary={
                  <Text as="span" font="label-sm">
                    {title.label}
                  </Text>
                }
              >
                <div className="pb-sm">
                  {/* The group's own page leads its list here, where there is no title to press. */}
                  {g.home ? (
                    <NavLink href={g.home} className={cn(navLink, "flex items-center")}>
                      {OVERVIEW}
                    </NavLink>
                  ) : null}
                  <Links group={g} />
                </div>
              </Disclosure>
            );
          })}
        </div>
        {/* Each group as wide as its links, the groups spread across the row and wrapping when it is narrow. */}
        <div className="hidden md:flex md:flex-wrap md:justify-between md:gap-x-xl md:gap-y-lg md:mt-lg md:border-t md:border-hairline-1 md:pt-lg">
          {liveGroups.map((g) => {
            const title = titleOf(g);
            return (
              <VStack key={g.id}>
                <Text as="h2" font="label-sm">
                  {title.href ? (
                    <NavLink href={title.href} font="label-sm" color="primary">
                      {title.label}
                    </NavLink>
                  ) : (
                    title.label
                  )}
                </Text>
                <Links group={g} />
              </VStack>
            );
          })}
        </div>
        {/* The monitors' verdict, then their logo and backlink, as the plan they give the nonprofit asks. */}
        <HStack wrap spacing="sm" className="py-lg">
          {/* UptimeRobot's own badge, which says whether the systems are up, leading to the status
              page; one for each appearance, as the logo beside it. The picture rather than its
              embed: the embed's frame is wider than the badge, which left a gap after it. */}
          <a
            href={site.status}
            target="_blank"
            rel="noreferrer"
            className={cn("inline-flex rounded-control", focusRing)}
          >
            {/* biome-ignore lint/performance/noImgElement: UptimeRobot's live badge, its width set by what it says */}
            <img
              src={`${site.statusBadge}&theme=light`}
              alt={`${site.name} status`}
              loading="lazy"
              className="block dark:hidden"
            />
            {/* biome-ignore lint/performance/noImgElement: UptimeRobot's live badge, its width set by what it says */}
            <img
              src={`${site.statusBadge}&theme=dark`}
              alt={`${site.name} status`}
              loading="lazy"
              className="hidden dark:block"
            />
          </a>
          <HStack spacing="xs">
            <Text font="caption">Monitored by</Text>
            <a
              href={site.monitor.href}
              target="_blank"
              rel="noreferrer"
              aria-label={site.monitor.name}
              className={cn("inline-flex rounded-control", focusRing)}
            >
              <Image src={black} alt="" className="h-hit-xs w-auto py-xs dark:hidden" />
              <Image src={white} alt="" className="hidden h-hit-xs w-auto py-xs dark:block" />
            </a>
          </HStack>
        </HStack>
      </Shell>
    </footer>
  );
}
