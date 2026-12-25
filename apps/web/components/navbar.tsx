"use client";

import { barItems, navGroups, type SiteLink, site } from "@ws/site";
import {
  ArchiveGlyph,
  ArrowOutGlyph,
  BookGlyph,
  CardLink,
  CardTitle,
  ChevronGlyph,
  ChipLink,
  cn,
  focusRing,
  followGlass,
  GlyphButton,
  HStack,
  LinkElement,
  LiquidGlass,
  MenuGlyph,
  MusicGlyph,
  NavLink,
  OrganizationGlyph,
  PeopleGlyph,
  PhotoGlyph,
  Shell,
  Spacer,
  SparkleGlyph,
  SunGlyph,
  Text,
  Tooltip,
  VStack,
} from "@ws/ui";
import { usePathname, useRouter } from "next/navigation";
import {
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ASK_ACTION } from "../content/assistant";
import { aiConfigured } from "../lib/ai";
import { chatAnew } from "../lib/ai/chat-session";
import { useViewer } from "../lib/auth/viewer";
import { openChatPage } from "../lib/reader/overlay";
import { SEARCH_OPENED } from "../lib/search/open";
import { AccountMenu } from "./account-menu";
import { Mark } from "./mark";
import { SearchButton } from "./site-search";
import { ThemeToggle } from "./theme-toggle";

const item = cn("inline-flex h-hit items-center rounded-control", focusRing);
const MENU = "site-menu";
/** How long the pointer rests on a group before its panel opens, and leaves before it closes. */
const HOVER_OPEN_MS = 120;
const HOVER_CLOSE_MS = 220;
/** A group that is one page (Music): its word goes there, with no panel that would hold it alone. */
const onePage = (href: string | undefined, links: SiteLink[]) =>
  links.length === 1 && links[0]?.href === href;
/** Where most go from a menu, loaded whole once the pointer or the keyboard is on them. */
const LIKELY = new Set(["/quran", site.library, `${site.practices}/prayer-times`, "/communities"]);
/** Each group's glyph in the phone's menu. */
const GROUP_GLYPHS: Record<string, typeof BookGlyph> = {
  scripture: BookGlyph,
  practices: SunGlyph,
  library: ArchiveGlyph,
  community: PeopleGlyph,
  music: MusicGlyph,
  studio: PhotoGlyph,
  legal: OrganizationGlyph,
};

/** The bar's controls a keyboard can reach, in order: the mark, the groups, the glyphs. */
const reachable = (bar: HTMLElement | null) =>
  [...(bar?.querySelectorAll<HTMLElement>("a[href], button") ?? [])].filter(
    (el) => el.getClientRects().length > 0,
  );

/** A place a group's panel lists beneath its own links, one line each: a community area, a row of the site map. */
export interface PanelRow {
  label: string;
  href: string;
}

/** One piece of glass follows the pointer or keyboard, then rests on the current section. */
function GroupLens({ current }: { current: number }) {
  const lens = useRef<HTMLLIElement>(null);
  useLayoutEffect(() => {
    const glass = lens.current;
    const row = glass?.parentElement;
    if (!glass || !row) return;

    const links = row.querySelectorAll("a");
    let target = row.querySelector<HTMLAnchorElement>("a:focus-visible, a:hover");
    const place = () => {
      const link = target ?? links[current];
      if (!link?.offsetWidth) {
        glass.style.opacity = "0";
        return;
      }
      // Start in place when the bar first appears or has no current section.
      if (glass.style.opacity !== "1") glass.style.transition = "none";
      const box = link.getBoundingClientRect();
      glass.style.transform = `translateX(${box.left - row.getBoundingClientRect().left}px)`;
      glass.style.width = `${box.width}px`;
      glass.style.opacity = "1";
      if (glass.style.transition) {
        glass.getBoundingClientRect();
        glass.style.removeProperty("transition");
      }
      followGlass(glass);
    };
    const track = (event: Event) => {
      let next = event.target instanceof Element ? event.target.closest("a") : null;
      if (event.type === "pointerleave") next = row.querySelector("a:focus-visible");
      if (event.type === "focusout") next = row.querySelector("a:hover");
      if (next === target) return;
      target = next;
      place();
    };
    const watch = new ResizeObserver(place);
    watch.observe(row);
    for (const link of links) watch.observe(link);
    const events = ["pointerover", "pointermove", "pointerleave", "focusin", "focusout"];
    for (const event of events) row.addEventListener(event, track);
    place();
    return () => {
      watch.disconnect();
      for (const event of events) row.removeEventListener(event, track);
    };
  }, [current]);

  return (
    <li
      ref={lens}
      aria-hidden
      className="pointer-events-none absolute left-0 h-hit-sm opacity-0 transition-[transform,width,opacity] duration-fast ease-settle motion-reduce:transition-none"
    >
      <span className="glass-edge block size-full rounded-pill bg-fill">
        <LiquidGlass within="ul" />
      </span>
    </li>
  );
}

/** The primary links and their wide panels share one menu across desktop and phone. */
export function Navbar({ areas }: { areas: Promise<PanelRow[]> }) {
  const areaRows = useAreaRows(areas);
  const path = usePathname();
  const router = useRouter();
  const [active, setActive] = useState<string | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const all = active === MENU;
  const open = active !== null;
  const bar = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const { viewer } = useViewer();

  // A panel opened by the pointer resting on its group, which closes as the pointer leaves, and
  // takes no focus; one opened by a press or a key stays until put away.
  const hovered = useRef(false);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const closeAll = useCallback(() => {
    clearTimeout(hoverTimer.current);
    hovered.current = false;
    setAccountOpen(false);
    setActive(null);
  }, []);
  const hoverOpen = (id: string, li: HTMLElement) => {
    clearTimeout(hoverTimer.current);
    if (accountOpen || (active !== null && !hovered.current)) return;
    hoverTimer.current = setTimeout(() => {
      trigger.current = li.querySelector("a");
      hovered.current = true;
      setActive(id);
    }, HOVER_OPEN_MS);
  };
  const hoverClose = () => {
    clearTimeout(hoverTimer.current);
    if (!hovered.current) return;
    hoverTimer.current = setTimeout(closeAll, HOVER_CLOSE_MS);
  };
  const hoverStay = () => {
    if (hovered.current) clearTimeout(hoverTimer.current);
  };
  useEffect(() => () => clearTimeout(hoverTimer.current), []);
  const pick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) closeAll();
  };
  const toggle = (id: string, button: HTMLElement) => {
    clearTimeout(hoverTimer.current);
    setAccountOpen(false);
    trigger.current = button;
    // A press on a panel the pointer opened keeps it open, now as if pressed.
    if (hovered.current && active === id) {
      hovered.current = false;
      return;
    }
    hovered.current = false;
    setActive((current) => (current === id ? null : id));
  };

  useEffect(() => {
    if (path) closeAll();
  }, [path, closeAll]);

  useEffect(() => {
    if (active && !hovered.current)
      panel.current?.querySelector<HTMLAnchorElement>("a[href]")?.focus();
  }, [active]);

  useEffect(() => {
    window.addEventListener(SEARCH_OPENED, closeAll);
    return () => window.removeEventListener(SEARCH_OPENED, closeAll);
  }, [closeAll]);

  useEffect(() => {
    if (!open) return;
    // Sheets own the inline scroll lock. The menu can close independently of them.
    const root = document.documentElement;
    root.dataset.menu = "open";
    const dismiss = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (panel.current?.contains(document.activeElement)) trigger.current?.focus();
      closeAll();
    };
    const resize = () => {
      if (!trigger.current?.getClientRects().length) closeAll();
    };
    window.addEventListener("keydown", dismiss);
    window.addEventListener("resize", resize);
    return () => {
      delete root.dataset.menu;
      window.removeEventListener("keydown", dismiss);
      window.removeEventListener("resize", resize);
    };
  }, [open, closeAll]);

  // In keyboard order the wide panel sits just after the button that opened it.
  const onPanelKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Tab" || !trigger.current) return;
    const links = [...(panel.current?.querySelectorAll<HTMLAnchorElement>("a[href]") ?? [])];
    if (e.shiftKey && e.target === links[0]) {
      e.preventDefault();
      trigger.current.focus();
      closeAll();
    } else if (!e.shiftKey && !all && e.target === links.at(-1)) {
      const controls = reachable(bar.current);
      const next = controls[controls.indexOf(trigger.current) + 1];
      if (next) {
        e.preventDefault();
        next.focus();
        closeAll();
      }
    }
  };

  const isCurrent = (href: string) => path === href || path.startsWith(`${href}/`);
  const current = barItems.findIndex((entry) => entry.within.some(isCurrent));
  const deepest = (hrefs: string[]) =>
    hrefs.filter(isCurrent).sort((a, b) => b.length - a.length)[0];

  const shown = barItems.find((entry) => entry.id === active);
  const inArea = path.startsWith("/communities/areas/");
  const here = shown && !(shown.id === "community" && inArea) ? deepest(shown.within) : undefined;
  const pageHere = all ? deepest(navGroups.flatMap((g) => g.links.map((l) => l.href))) : undefined;

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: watch focus leaving the navbar and its panel
    <div
      className="sticky top-0 z-bar [:root:fullscreen_&]:hidden"
      onBlur={(event) => {
        if (open && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          closeAll();
        }
      }}
    >
      <header className="bar-glass bar-flush">
        <Shell>
          <nav ref={bar} className="flex h-hit items-center" aria-label="Primary">
            {/* The mark leads, and carries the link alone on a phone, where the bar has the
                four glyphs to fit and the name would crowd them. The label is on the anchor so
                the link is named either way. */}
            <Text
              color="primary"
              as={LinkElement}
              href="/"
              font="label"
              aria-label={site.name}
              className={cn(item, "shrink-0 gap-sm")}
              onClick={pick}
            >
              <Mark size={24} priority />
              <span className="hidden sm:inline">{site.name}</span>
            </Text>
            <ul className="relative mx-auto hidden items-center lg:flex">
              <GroupLens current={current} />
              {barItems.map((entry, index) => {
                const within = current === index;
                const panels = !onePage(entry.href, entry.links);
                return (
                  <li
                    key={entry.id}
                    className="flex items-center"
                    onPointerEnter={(event) => {
                      if (panels && event.pointerType === "mouse")
                        hoverOpen(entry.id, event.currentTarget);
                    }}
                    onPointerLeave={(event) => {
                      if (event.pointerType === "mouse") hoverClose();
                    }}
                  >
                    <NavLink
                      href={entry.href}
                      font={within ? "label-sm" : "subhead"}
                      selected={within}
                      // The group holds the page; only its own address is the page itself.
                      {...(within && path !== entry.href ? { "aria-current": "true" } : {})}
                      onClick={pick}
                      // Its panel opens under the pointer, and from the keyboard on the down arrow.
                      onKeyDown={(event) => {
                        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
                          return;
                        const link = event.currentTarget;
                        if (event.key === "ArrowDown" && panels) {
                          event.preventDefault();
                          if (active === entry.id) {
                            hovered.current = false;
                            clearTimeout(hoverTimer.current);
                            panel.current?.querySelector("a")?.focus();
                          } else toggle(entry.id, link);
                          return;
                        }
                        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
                        event.preventDefault();
                        const links = [...(link.closest("ul")?.querySelectorAll("a") ?? [])];
                        const step = event.key === "ArrowRight" ? 1 : -1;
                        closeAll();
                        links[(links.indexOf(link) + step + links.length) % links.length]?.focus();
                      }}
                      {...(panels
                        ? {
                            "aria-controls": MENU,
                            "aria-expanded": active === entry.id,
                            "aria-keyshortcuts": "ArrowDown",
                          }
                        : {})}
                      className="relative h-hit px-md"
                    >
                      {entry.label}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
            <span className="flex-1 lg:hidden" />
            <HStack spacing="xs">
              <Tooltip label="Search (/)">
                <SearchButton onOpen={closeAll} />
              </Tooltip>
              {aiConfigured ? (
                <Tooltip label={ASK_ACTION}>
                  <GlyphButton
                    variant="glass"
                    aria-label={ASK_ACTION}
                    // The chat's own page with a new conversation, ready to type into; one still
                    // answering is kept rather than cut off, and a saved one stays in History.
                    onClick={() => {
                      closeAll();
                      chatAnew();
                      openChatPage((href) => router.push(href), site.chat);
                    }}
                  >
                    <SparkleGlyph />
                  </GlyphButton>
                </Tooltip>
              ) : null}
              <Tooltip label="Appearance">
                <ThemeToggle onClickCapture={closeAll} />
              </Tooltip>
              <AccountMenu
                viewer={viewer}
                open={accountOpen}
                onOpenChange={(next) => {
                  if (next) closeAll();
                  setAccountOpen(next);
                }}
              />
              <GlyphButton
                variant="glass"
                onClick={(event) => toggle(MENU, event.currentTarget)}
                aria-label={all ? "Close menu" : "Open menu"}
                aria-expanded={all}
                aria-controls={MENU}
                className="lg:hidden"
              >
                <MenuGlyph open={all} />
              </GlyphButton>
            </HStack>
          </nav>
        </Shell>
      </header>

      {open ? (
        <div
          aria-hidden
          onClick={() => {
            trigger.current?.focus();
            closeAll();
          }}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") hoverClose();
          }}
          className="menu-scrim absolute inset-x-0 top-full z-menu h-dvh bg-scrim"
        />
      ) : null}

      {/* biome-ignore lint/a11y/noStaticElementInteractions: keep the panel in the trigger’s tab order */}
      <div
        id={MENU}
        ref={panel}
        hidden={!open}
        onKeyDown={onPanelKey}
        onPointerEnter={hoverStay}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") hoverClose();
        }}
        className="menu-panel bar-glass absolute inset-x-0 top-full z-menu"
      >
        {open ? (
          <Shell className="py-section-sm">
            {shown ? (
              <nav
                aria-label={shown.label}
                className="grid gap-md lg:grid-cols-[1fr_3fr] lg:gap-xl"
              >
                <VStack spacing="xs">
                  <Text as="h2" font="heading">
                    {shown.links.some((link) => link.href === shown.href) ? (
                      shown.label
                    ) : (
                      <NavLink
                        href={shown.href}
                        font="heading"
                        color="primary"
                        onClick={pick}
                        className="items-baseline gap-xs"
                      >
                        {shown.label}
                        <ChevronGlyph color="secondary" className="heading-chevron" aria-hidden />
                      </NavLink>
                    )}
                  </Text>
                  <Text font="caption">{shown.description}</Text>
                </VStack>
                <VStack spacing="md">
                  <ul className="grid auto-rows-fr gap-sm lg:grid-cols-3">
                    {shown.links.map((link) => (
                      <li key={link.href}>
                        <PanelLink
                          variant="tile"
                          link={link}
                          selected={link.href === here}
                          onPick={pick}
                        />
                      </li>
                    ))}
                  </ul>
                  <PanelRows
                    rows={[
                      // The chat's row only where there is a chat to open.
                      ...shown.rows.filter((row) => aiConfigured || row.href !== site.chat),
                      ...(shown.id === "community" ? areaRows : []),
                    ]}
                    path={path}
                    onPick={pick}
                  />
                </VStack>
              </nav>
            ) : (
              <nav aria-label="Site map">
                {/* Each place once: its glyph and name, and under the name the pages it holds. */}
                <ul className="menu-places grid items-start gap-x-xl gap-y-sm sm:grid-cols-2">
                  {barItems.map(({ id, label, href }) => {
                    const links = navGroups.find((group) => group.id === id)?.links ?? [];
                    const Glyph = GROUP_GLYPHS[id] ?? BookGlyph;
                    return (
                      <li key={id} className="grid grid-cols-[auto_1fr] items-center gap-x-md">
                        <Glyph aria-hidden color="secondary" className="size-icon-lg" />
                        <NavLink
                          href={href}
                          font="heading"
                          color="primary"
                          selected={pageHere === href || path === href}
                          onClick={pick}
                          className="flex min-h-hit w-full"
                        >
                          {label}
                        </NavLink>
                        {onePage(href, links) ? null : (
                          <ul className="col-start-2 flex flex-wrap gap-xs pb-sm">
                            {links.map((link) => (
                              <li key={link.href}>
                                <ChipLink
                                  href={link.href}
                                  selected={pageHere === link.href}
                                  onClick={pick}
                                >
                                  {link.label}
                                </ChipLink>
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </nav>
            )}
          </Shell>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The areas, which arrive after the menu's main links: read into state as they come, so a panel
 * that opens or closes while they are on their way never suspends (`use` on the promise did, and
 * React warned that a suspended render did not read it again once the panel had moved on).
 */
function useAreaRows(areas: Promise<PanelRow[]>): PanelRow[] {
  const [rows, setRows] = useState<PanelRow[]>([]);
  useEffect(() => {
    let live = true;
    areas.then(
      (got) => live && setRows(got),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [areas]);
  return rows;
}

/** The lines under a panel's tiles: the group's rows, and the Communities' areas once they have come. */
function PanelRows({
  rows,
  path,
  onPick,
}: {
  rows: PanelRow[];
  path: string;
  onPick: PanelLinkProps["onPick"];
}) {
  if (!rows.length) return null;
  return (
    // One run that wraps, each line as wide as its name: set to the tiles' columns, a short name
    // stood a column's width from its chevron.
    <ul className="flex flex-wrap gap-x-lg">
      {rows.map((link) => (
        <li key={link.href}>
          <PanelLink variant="row" link={link} selected={link.href === path} onPick={onPick} />
        </li>
      ))}
    </ul>
  );
}

interface PanelLinkProps {
  /** A tile includes the description; a row is the name alone. */
  variant: "tile" | "row";
  link: Pick<SiteLink, "label" | "href" | "description" | "external">;
  /** The page the reader is on. */
  selected: boolean;
  onPick: (event: MouseEvent<HTMLAnchorElement>) => void;
}

/** One place in a group's wide panel, and that it leads on. */
function PanelLink({ variant, link, selected, onPick }: PanelLinkProps) {
  const [intent, setIntent] = useState(false);
  const likely = LIKELY.has(link.href);
  const shared = {
    ...(likely
      ? {
          onPointerEnter: (event: PointerEvent<HTMLAnchorElement>) => {
            if (event.pointerType === "mouse") setIntent(true);
          },
          onFocus: (event: FocusEvent<HTMLAnchorElement>) => {
            if (event.currentTarget.matches(":focus-visible")) setIntent(true);
          },
          prefetch: intent || undefined,
        }
      : {}),
    href: link.href,
    onClick: onPick,
    ...(link.external ? { target: "_blank", rel: "noreferrer" } : {}),
  };
  // The lines under a panel's tiles lead on in the accent; a tile's stay quiet.
  const tint = variant === "row" ? "accent" : "tertiary";
  const end = link.external ? <ArrowOutGlyph color={tint} /> : <ChevronGlyph color={tint} />;
  if (variant === "tile")
    return (
      <CardLink as={LinkElement} {...shared} selected={selected} className="block h-full">
        <VStack spacing="xs">
          <HStack>
            <CardTitle>{link.label}</CardTitle>
            <Spacer />
            {end}
          </HStack>
          {link.description ? (
            <Text as="span" font="caption" color="secondary">
              {link.description}
            </Text>
          ) : null}
        </VStack>
      </CardLink>
    );
  return (
    <NavLink
      as={LinkElement}
      {...shared}
      font="caption"
      selected={selected}
      className="inline-flex min-h-hit-sm gap-xs"
    >
      {link.label}
      {end}
    </NavLink>
  );
}
