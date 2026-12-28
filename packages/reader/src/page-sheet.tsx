"use client";

import { designTokens } from "@ws/tokens";
import {
  ArrowOutGlyph,
  ChevronGlyph,
  CloseGlyph,
  cn,
  ExpandGlyph,
  focusRing,
  GlyphButton,
  type GlyphButtonProps,
  GlyphLink,
  LiquidGlass,
  ThinkingStar,
  UI_COPY,
} from "@ws/ui";
import type { ComponentProps, CSSProperties, ReactNode } from "react";
import {
  Component,
  createContext,
  createRef,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { useHoldWait, useWaits, WaitContext } from "./dock.tsx";
import { holdOpen, inFullscreen, useExpanded } from "./sheet-screen.ts";

/**
 * A pull past this share of the sheet's height, or a flick faster than this, lowers it. `Sheet`
 * reads the same pair, so the two sheets lower alike.
 */
const { share: DISMISS_SHARE, speed: DISMISS_SPEED } = designTokens.motion.pull;
/** How long the house fade takes, which what a page brings into a waiting bar comes in with. */
const SETTLE_MS = designTokens.motion.duration.settle.ms;

/**
 * The bar's height written to the sheet as the browser first reads the bar, in a page the server
 * drew: the room the page keeps beneath the bar is right in the first paint, where the sheet's
 * own measure comes only once the scripts have loaded and would move the page then.
 */
const MEASURE_BAR =
  '(function(s){var b=s.previousElementSibling,h=b&&b.offsetHeight;if(h)s.parentElement.style.setProperty("--page-sheet-bar",h+"px")})(document.currentScript)';
/** Nothing changes it: it only tells a page the server drew from one drawn in the browser. */
const never = () => () => {};

interface ContentProps {
  open: boolean;
  pageKey: string | undefined;
  children: ReactNode;
}

/**
 * The page inside the sheet. When the page is taken away while the sheet is lowering (a back
 * button, a close that navigates), a copy of it stays on screen until the sheet has gone, so the
 * sheet never lowers empty. The copy is made just before the page's DOM changes, which only a
 * class component can hook, and dropped when the sheet opens again.
 */
class Content extends Component<ContentProps> {
  live = createRef<HTMLDivElement>();
  ghost = createRef<HTMLDivElement>();

  getSnapshotBeforeUpdate(prev: ContentProps) {
    const live = this.live.current;
    if (!live || this.props.open || prev.pageKey === this.props.pageKey) return null;
    return { node: live.cloneNode(true), scrollTop: live.parentElement?.scrollTop ?? 0 };
  }

  componentDidUpdate(prev: ContentProps, _: unknown, snapshot: { node: Node; scrollTop: number }) {
    const live = this.live.current;
    const ghost = this.ghost.current;
    if (!live || !ghost) return;
    if (snapshot) {
      ghost.replaceChildren(snapshot.node);
      ghost.hidden = false;
      live.hidden = true;
      if (live.parentElement) live.parentElement.scrollTop = snapshot.scrollTop;
    } else if (this.props.open && !prev.open) {
      ghost.replaceChildren();
      ghost.hidden = true;
      live.hidden = false;
    }
  }

  render() {
    return (
      <>
        <div ref={this.live} className="page-sheet-content">
          {this.props.children}
        </div>
        <div ref={this.ghost} className="page-sheet-content" hidden aria-hidden inert />
      </>
    );
  }
}

interface PageSheetProps {
  open: boolean;
  /** Called by the lower button, Escape, the scrim, and a pull down on touch. */
  onClose: () => void;
  /** What the lower button is called: "Close", or "Minimize" where lowering keeps the page. */
  closeLabel?: string;
  /**
   * The lower button's glyph: the chevron where the page drops back down to be found again, the
   * x where lowering lets it go, as a sheet stacked in the reader does.
   */
  closeGlyph?: "chevron" | "x";
  /**
   * Where lowering keeps the page, a second way out that lets it go: an x after the lower button,
   * named Close. Leave it out and the lower button is the only way out.
   */
  onDismiss?: () => void;
  /** Names the sheet for assistive technology: the page it holds. */
  label: string;
  /** The page's name, floating at the bar's leading end above the page as it scrolls. */
  title?: ReactNode;
  /** A quieter line beneath the title: "Sura 2 · 286 verses". */
  caption?: ReactNode;
  /** A glyph before the title, naming the kind of page: the sparkle for a conversation. */
  icon?: ReactNode;
  /**
   * The page on its way fills the bar's second row (`PageSheetRow`): the bar keeps that row's
   * room while it is empty, so it stands at one height as the page comes in.
   */
  rowAhead?: boolean | undefined;
  /**
   * 0 for a sheet over the page, 1 and up for sheets stacked over it. Every level is the same
   * size; while one is over it, pass `receded` so the one beneath steps back. A level stacks over
   * the one beneath by coming after it, so render the levels in order.
   */
  level?: number;
  receded?: boolean;
  /**
   * How many open sheets this one stands over. Each sits a step lower than the one beneath, so
   * the edge of the sheet it came from shows above it, dimmed: the way back is in view.
   */
  depth?: number;
  /** The sheet's menu: glyph buttons at the top trailing corner, after the page's own, last. */
  actions?: ReactNode;
  /**
   * A page pushed inside the sheet over another, as a navigation stack does: a round back button
   * at the bar's leading end, before the title, named for the page it returns to. The lower button
   * still lowers the whole sheet. Set as a page (`presentation`), it is the way out.
   */
  back?: { label?: string | undefined; onBack: () => void } | undefined;
  /** A navigation is in flight: the page fades and the tracing star sits at the center. */
  busy?: boolean;
  /**
   * Where Expand goes instead of growing the sheet: a page of its own for what the sheet holds
   * (the chat's `/chat`). Without it, Expand grows the sheet and Collapse brings it back.
   */
  onExpand?: (() => void) | undefined;
  /**
   * The full page of what the sheet holds (a sura's `/quran/2`), opened in a new tab from an arrow
   * beside the sheet's own buttons, so a passage met in a sheet can be read in the reader while
   * the page beneath stays. Leave it out where what the sheet holds has no page.
   */
  pageHref?: string | undefined;
  /** Changes when the page inside changes: the sheet scrolls back to the top. */
  pageKey?: string | undefined;
  /**
   * How the first level presents its page. `sheet` rises over the page beneath. `page` pushes it
   * in under the navbar as a page of its own: the window beneath the navbar with no edge, corner
   * or scrim, its bar the navbar's second row, with `back` the one way out (no size or lower
   * buttons, no pull, and Escape leaves it be). A level over another is always a sheet.
   */
  presentation?: "sheet" | "page";
  /**
   * What a page stands beneath: the navbar alone (`bar`), or the navbar and the section's own
   * bar under it (`bars`), which then stays in view above every page. A sheet takes no notice.
   */
  under?: "bar" | "bars";
  /**
   * With a page taking another's place inside the open sheet: the side the new one comes in
   * from, the trailing one (`ahead`) or the leading (`back`), once it has arrived (`settled`).
   * Leave it out and pages change in place.
   */
  turn?: "ahead" | "back" | undefined;
  /** False while `pageKey` names a page that has not arrived yet, so the turn waits for it. */
  settled?: boolean;
  /**
   * What ends a page pushed under the navbar: the site's footer, after the page's content and at
   * the window's width. The page scrolls on its own over a base that is hidden, so the footer
   * under that base is out of reach and the page ends on its own. A sheet has none: the page
   * beneath it keeps its footer.
   */
  foot?: ReactNode;
  children: ReactNode;
}

/**
 * The page sheet: a page presented over another, as Safari and Books present one. It rises from
 * the foot of the viewport to just beneath the navbar, full width on a phone, a reading column
 * wide on a desk and wider on a large display (`screen.wide`), with the sheet's corners (`radius-sheet`) at the top and the panel's gloss. Its
 * bar floats the page's name at the leading end, so the page itself need not open on a title. It
 * scrolls on its own; the page beneath is dimmed and stays where it was. The lower button (a
 * chevron: the content drops back down) sits at the top trailing corner in glass beside any
 * actions, above the page as it scrolls. A pull down from the top lowers it on touch, with no drag
 * indicator. Escape and the scrim lower it too. On a desk the first sheet opens at the column and
 * offers to expand, taking the screen beneath the navbar less a margin, and collapse again; the
 * choice holds while the sheet comes and goes; a sheet whose page has an address of its own
 * (`onExpand`, the chat) opens that page instead. The sheet is one persistent element, so pages
 * change inside it without it moving.
 *
 * `presentation="page"` sets the same element, with the same bar and the same slots, as a page
 * pushed under the navbar rather than a sheet over one, so a section can move between the two
 * without its pages knowing.
 */
export function PageSheet({
  open,
  onClose,
  closeLabel = UI_COPY.close,
  closeGlyph = "chevron",
  onDismiss,
  label,
  title,
  caption,
  icon,
  rowAhead = false,
  level = 0,
  receded = false,
  depth = 0,
  actions,
  back,
  busy = false,
  pageKey,
  onExpand,
  pageHref,
  presentation = "sheet",
  under = "bar",
  turn,
  settled = true,
  foot,
  children,
}: PageSheetProps) {
  // Only the first level is ever a page; what rises over it is a sheet.
  const paged = presentation === "page" && level === 0;
  const panel = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const [drag, setDrag] = useState(0);
  const [dragging, setDragging] = useState(false);
  const wasOpen = useRef(open);
  const [slot, setSlot] = useState<HTMLSpanElement | null>(null);
  const [backSlot, setBackSlot] = useState<HTMLSpanElement | null>(null);
  const [titleSlot, setTitleSlot] = useState<HTMLSpanElement | null>(null);
  const [row, setRow] = useState<HTMLDivElement | null>(null);
  const [rowTrail, setRowTrail] = useState<HTMLSpanElement | null>(null);
  const [footer, setFooter] = useState<HTMLDivElement | null>(null);
  const [main, setMain] = useState<HTMLDivElement | null>(null);
  const [expanded, setExpanded] = useExpanded();
  const returnFocus = useRef<HTMLElement | null>(null);
  // The sheet's waits (its own, and a page's progress inside it) are said by the dock's status
  // region under a DockHost, else by the sheet's own. Either stays on the page, as a region that
  // mounts with each wait does not, and some screen readers skip those.
  const outer = useContext(WaitContext);
  const own = useWaits();
  const hold = outer ?? own.hold;
  useHoldWait(hold, open && busy);

  // A bar that stood without its page's controls while the page was on its way: what the page
  // then puts in it comes in with the house fade, as the page does. A page that takes another's
  // place in one step finds the last one's controls there and swaps its own for them, with no
  // fade to blink the bar.
  // True on the server and while its page is taken over, then false: the measure's script is
  // part of a page the server drew, and never of one drawn in the browser, where it would not run.
  const served = useSyncExternalStore(
    never,
    () => false,
    () => true,
  );
  const [bare, setBare] = useState(!settled);
  useLayoutEffect(() => {
    if (settled) return;
    setBare(![row, rowTrail, slot, titleSlot].some((el) => el?.hasChildNodes()));
  }, [settled, row, rowTrail, slot, titleSlot]);
  useEffect(() => {
    if (!settled || !bare) return;
    const done = window.setTimeout(() => setBare(false), SETTLE_MS);
    return () => window.clearTimeout(done);
  }, [settled, bare]);

  // A new page starts at its top. A verse link then scrolls on from there.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the page key is the trigger
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [pageKey]);

  // A page that takes another's place in the open sheet comes in from the side it is on, once it
  // has arrived. The page a sheet opens on does not: the sheet's own entrance carries it.
  const turned = useRef({ key: pageKey, open });
  useLayoutEffect(() => {
    const last = turned.current;
    if (!open) {
      last.open = false;
      return;
    }
    if (!settled || (last.key === pageKey && last.open)) return;
    const changed = last.open && last.key !== pageKey;
    turned.current = { key: pageKey, open: true };
    const el = body.current?.querySelector<HTMLElement>(
      ":scope > .page-sheet-content:not([hidden])",
    );
    if (!el) return;
    el.removeAttribute("data-turn");
    if (!changed || !turn) return;
    // Read back so the attribute going and coming is two styles, and the animation runs again.
    void el.offsetWidth;
    el.setAttribute("data-turn", turn);
  }, [open, pageKey, settled, turn]);

  // The bar floats over the page, so the page keeps room beneath it as tall as the bar is: the
  // body's top padding, where a verse scrolled to lands, and where a pinned title sticks. Written
  // to the panel directly, so a bar growing its second row never renders the sheet.
  useLayoutEffect(() => {
    const el = panel.current;
    const top = bar.current;
    if (!el || !top) return;
    const measure = () => el.style.setProperty("--page-sheet-bar", `${top.offsetHeight}px`);
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(top);
    return () => sizes.disconnect();
  }, []);

  // Focus moves into the sheet as it opens and back to where it was as it lowers.
  useEffect(() => {
    if (open && !wasOpen.current) {
      returnFocus.current = document.activeElement as HTMLElement | null;
      // The dock's field keeps the caret when it is what opened the sheet (the chat's composer).
      if (!document.activeElement?.closest("[data-dock]"))
        panel.current?.focus({ preventScroll: true });
    } else if (!open && wasOpen.current) {
      const el = returnFocus.current;
      if (el && document.contains(el)) el.focus({ preventScroll: true });
    }
    wasOpen.current = open;
  }, [open]);

  // The page beneath does not scroll while a sheet is up, and the last sheet to lower, whatever
  // its level, takes the browser out of full screen with it.
  useEffect(() => {
    if (!open) return;
    return holdOpen();
  }, [open]);

  // Escape lowers the sheet, unless a modal dialog or the dock's field has it first. A page is
  // not left by Escape.
  useEffect(() => {
    if (!open || paged) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector("dialog:modal, [data-dock][data-open='true']")) return;
      // In full screen the browser takes Escape to leave it; the sheet collapses with it and stays.
      if (inFullscreen()) return;
      // The top sheet lowers first; the one beneath waits its turn.
      if (receded) return;
      // Spent here: a dialog that opens to ask before the sheet lowers would take the same press
      // as its own Escape and close again unseen.
      e.preventDefault();
      close.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, receded, paged]);

  // A pull down lowers the sheet on touch: from the bar, or from anywhere once the page is at its
  // top. A page has no pull: the browser's own swipe back is its gesture.
  useEffect(() => {
    const el = panel.current;
    const scroller = body.current;
    if (!open || paged || !el || !scroller) return;
    let startY = 0;
    let startT = 0;
    let dy = 0;
    let tracking = false;
    let pulling = false;
    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t || e.touches.length !== 1) return;
      const inBar = (e.target as Element | null)?.closest(".page-sheet-bar");
      tracking = Boolean(inBar) || scroller.scrollTop <= 0;
      pulling = false;
      startY = t.clientY;
      startT = e.timeStamp;
      dy = 0;
    };
    const onMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!tracking || !t) return;
      dy = t.clientY - startY;
      if (!pulling) {
        if (dy < 0) {
          tracking = false;
          return;
        }
        if (dy < 8) return;
        pulling = true;
        setDragging(true);
      }
      e.preventDefault();
      setDrag(Math.max(0, dy));
    };
    const onEnd = (e: TouchEvent) => {
      if (pulling) {
        const speed = dy / Math.max(1, e.timeStamp - startT);
        setDragging(false);
        setDrag(0);
        if (dy > el.clientHeight * DISMISS_SHARE || speed > DISMISS_SPEED) close.current();
      }
      tracking = false;
      pulling = false;
    };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onEnd);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, [open, paged]);

  return (
    <>
      {paged ? null : (
        <div
          aria-hidden
          className="page-sheet-scrim"
          data-open={open}
          data-level={level}
          onClick={() => onClose()}
        />
      )}
      {/* biome-ignore lint/a11y/useAriaPropsSupportedByRole: a dialog or a region, and both take a name */}
      <div
        ref={panel}
        // A dialog, not a modal one: the navbar and the dock stay live outside it by design, and
        // the sheets beneath it are inert, so what a screen reader is told matches what works.
        // Set as a page it is a region of the page, named for what it holds.
        role={paged ? "region" : "dialog"}
        aria-label={label}
        aria-hidden={!open}
        // A closed sheet and one beneath another are out of reach for the keyboard and assistive
        // technology alike: only the top sheet, the bar and the dock take focus.
        inert={!open || receded}
        tabIndex={-1}
        // The measure's script has written the bar's height to the style before this is taken over.
        suppressHydrationWarning
        className="page-sheet outline-none"
        data-open={open}
        data-dragging={dragging}
        data-busy={busy}
        data-level={level}
        data-receded={receded}
        data-presentation={paged ? "page" : "sheet"}
        data-under={paged ? under : undefined}
        // A sheet that expands to a page of its own never grows in place, and a page has no size.
        data-expanded={expanded && !onExpand && !paged}
        style={{ "--page-sheet-drag": `${drag}px`, "--page-sheet-depth": depth } as CSSProperties}
      >
        <div ref={bar} className="page-sheet-bar" data-bare={bare}>
          <div className="page-sheet-bar-main">
            <div className="page-sheet-lead">
              {back ? (
                <PageSheetButton
                  // Named for where it goes, or plainly where that page's name is not known.
                  aria-label={back.label ? UI_COPY.backTo(back.label) : UI_COPY.back}
                  title={back.label ?? UI_COPY.back}
                  className="page-sheet-back"
                  onClick={() => back.onBack()}
                >
                  <ChevronGlyph direction="back" />
                </PageSheetButton>
              ) : null}
              <span ref={setBackSlot} className="contents" />
              <span
                key={String(title)}
                className="page-sheet-title flex min-w-0 flex-1 items-center gap-sm"
              >
                {icon && title ? (
                  <span
                    className="flex size-icon-md shrink-0 items-center justify-center text-ink-2"
                    aria-hidden
                  >
                    {icon}
                  </span>
                ) : null}
                <span className="page-sheet-named min-w-0">
                  {title ? <span className="text-label truncate text-ink-1">{title}</span> : null}
                  {caption ? (
                    <span className="text-caption truncate text-ink-3">{caption}</span>
                  ) : null}
                </span>
                <span ref={setTitleSlot} className="page-sheet-title-slot" />
              </span>
            </div>
            {/* The page's second row (`PageSheetRow`): beneath the name, or on a wide page, between
                the name and the controls, as one row. */}
            <div ref={setRow} className="page-sheet-subbar" data-ahead={rowAhead || undefined} />
            <div className="page-sheet-trail">
              {/* Where the second row's trailing controls stand once it shares the bar's one row
                  (`PageSheetRowTrail`), as their own capsule before the page's. */}
              <span ref={setRowTrail} className="page-sheet-row-trail" />
              {/* Two capsules, as the app's toolbar groups its items: the page's (what the page adds,
                play, then the sheet's menu, which stands last as the app's More does), then the
                sheet's own (its size and close). Set as a page, each control is glass of its own
                and these are only rows. */}
              <div className={paged ? BAR_ROW : BAR_CAPSULE}>
                <span ref={setSlot} className="page-sheet-slot contents" />
                {actions}
              </div>
              <div className={paged ? BAR_ROW : BAR_CAPSULE}>
                {pageHref && !paged && !receded ? (
                  <GlyphLink
                    as="a"
                    href={pageHref}
                    target="_blank"
                    rel="noopener"
                    variant="glass"
                    aria-label={UI_COPY.openInNewTab}
                    title={UI_COPY.openInNewTab}
                    className="pointer-events-auto"
                  >
                    <ArrowOutGlyph />
                  </GlyphLink>
                ) : null}
                {paged || receded ? null : onExpand ? (
                  <PageSheetButton
                    aria-label="Open as a page"
                    title="Open as a page"
                    className="hidden md:flex"
                    onClick={() => onExpand()}
                  >
                    <ExpandGlyph />
                  </PageSheetButton>
                ) : (
                  <PageSheetButton
                    aria-label={expanded ? "Collapse" : "Expand"}
                    aria-pressed={expanded}
                    className="hidden md:flex"
                    onClick={() => setExpanded(!expanded)}
                  >
                    <ExpandGlyph collapse={expanded} />
                  </PageSheetButton>
                )}
                {paged ? null : (
                  <PageSheetButton aria-label={closeLabel} onClick={() => onClose()}>
                    {closeGlyph === "x" ? <CloseGlyph /> : <ChevronGlyph direction="down" />}
                  </PageSheetButton>
                )}
                {onDismiss && !paged ? (
                  <PageSheetButton aria-label={UI_COPY.close} onClick={() => onDismiss()}>
                    <CloseGlyph />
                  </PageSheetButton>
                ) : null}
              </div>
            </div>
          </div>
        </div>
        {served ? (
          // biome-ignore lint/security/noDangerouslySetInnerHtml: a constant of this module, run as the bar is first read
          <script dangerouslySetInnerHTML={{ __html: MEASURE_BAR }} />
        ) : null}
        <div ref={setMain} className="page-sheet-main">
          <div ref={body} className="page-sheet-body" data-sheet-body="">
            <SlotContext.Provider
              value={{
                actions: slot,
                back: backSlot,
                title: titleSlot,
                row,
                rowTrail,
                footer,
                main,
                inside: true,
                paged,
              }}
            >
              <WaitContext.Provider value={hold}>
                <Content open={open} pageKey={pageKey}>
                  {children}
                </Content>
              </WaitContext.Provider>
            </SlotContext.Provider>
            {paged && foot ? <div className="page-sheet-foot">{foot}</div> : null}
          </div>
          <div ref={setFooter} className="page-sheet-footer" />
          {busy ? (
            <div className="page-sheet-progress">
              <ThinkingStar announce={false} />
            </div>
          ) : null}
          {outer ? null : (
            <span role="status" className="sr-only">
              {own.waiting ? UI_COPY.loading : ""}
            </span>
          )}
        </div>
      </div>
    </>
  );
}

/* A sheet's bar groups its controls in one capsule of glass, which they lie in with none of their own. */
const BAR_CAPSULE = "glass-group bar-float";
/* A page's bar, under the navbar, stands each control in glass of its own, as the navbar's glyphs
   are: the group is only their row, and one with nothing in it takes no room. */
const BAR_ROW = "flex items-center gap-xs [&:not(:has(a,button))]:hidden";

const SlotContext = createContext<{
  actions: HTMLElement | null;
  /** The bar's leading end, before the name: where a page pushed inside the sheet puts its back. */
  back: HTMLElement | null;
  /** The bar's name, which a page may take over with its own (`PageSheetTitle`). */
  title: HTMLElement | null;
  row: HTMLElement | null;
  /** The bar's trailing end, before the page's capsule, where a wide page's row ends (`PageSheetRowTrail`). */
  rowTrail: HTMLElement | null;
  footer: HTMLElement | null;
  /** Everything under the bar, which the scrolling page sits in: where every wait is centered. */
  main: HTMLElement | null;
  inside: boolean;
  /** Set as a page under the navbar, where each of the bar's controls is glass of its own. */
  paged: boolean;
}>({
  actions: null,
  back: null,
  title: null,
  row: null,
  rowTrail: null,
  footer: null,
  main: null,
  inside: false,
  paged: false,
});

/**
 * A sheet's page set as a page of its own (the chat at `/chat`, as it is in its sheet): the bar
 * the sheet would float, as a row at the head of the page, the page's name at its leading end and
 * what the page puts in its toolbar (`PageSheetActions`) at the trailing end, so the same page
 * reads the same in a sheet and out of one. The name is the bar's, not the page's heading. The bar
 * stays pinned under the navbar as the page scrolls, the same breath above its row as below.
 */
export function PageSheetFrame({ title, children }: { title: string; children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLSpanElement | null>(null);
  const [backSlot, setBackSlot] = useState<HTMLSpanElement | null>(null);
  const [titleSlot, setTitleSlot] = useState<HTMLSpanElement | null>(null);
  return (
    <SlotContext.Provider
      value={{
        actions: slot,
        back: backSlot,
        title: titleSlot,
        row: null,
        rowTrail: null,
        footer: null,
        main: null,
        inside: false,
        paged: false,
      }}
    >
      <div className="page-sheet-frame">
        <div className="page-sheet-frame-head flex min-h-hit items-center gap-xs py-sm">
          <span ref={setBackSlot} className="contents" />
          <span
            className="page-sheet-named text-title min-w-0 flex-1 truncate text-ink-1"
            aria-hidden
          >
            {title}
          </span>
          <span ref={setTitleSlot} className="page-sheet-title-slot" />
          <div className="glass-group bar-float">
            <LiquidGlass floating kind="surface" />
            <span ref={setSlot} className="contents" />
          </div>
        </div>
        {children}
      </div>
    </SlotContext.Provider>
  );
}

/**
 * Controls a page puts in its sheet's toolbar, at the trailing end before the sheet's menu and
 * its size and close buttons: a page renders this anywhere in its content, and the buttons appear in the bar, above the page as it
 * scrolls, for as long as the page is open.
 */
export function PageSheetActions({ children }: { children: ReactNode }) {
  const { actions } = useContext(SlotContext);
  return actions ? createPortal(children, actions) : null;
}

/**
 * The page's own name in the bar, in place of the one the sheet was given: the sura's, which
 * says how far through it the reader is and opens the suras. A page renders this anywhere in its
 * content; while it does, the sheet's own name gives way, so the name is never in the bar twice.
 */
export function PageSheetTitle({ children }: { children: ReactNode }) {
  const { title } = useContext(SlotContext);
  return title ? createPortal(children, title) : null;
}

/**
 * The way back from a page the sheet's page has pushed inside itself (a chat's History), as a
 * navigation stack's back: the round back button at the bar's leading end, before the name, named
 * for where it returns. A page renders this anywhere in its content while it shows the pushed
 * page; the same on a sheet's page set as a page of its own (`PageSheetFrame`).
 */
export function PageSheetBack({ label, onBack }: { label: string; onBack: () => void }) {
  const { back } = useContext(SlotContext);
  return back
    ? createPortal(
        <PageSheetButton
          aria-label={UI_COPY.backTo(label)}
          title={label}
          className="page-sheet-back"
          onClick={onBack}
        >
          <ChevronGlyph direction="back" />
        </PageSheetButton>,
        back,
      )
    : null;
}

/**
 * A second row of the sheet's bar, as the scripture pages have beneath the navbar: a page renders
 * this anywhere in its content, and what it holds sits under the page's name, above the page as it
 * scrolls, for as long as the page is open. A page that renders none has a one-row bar. What it
 * holds starts at the leading edge, in line with the name above and the bars above that, as a
 * toolbar's first item does; a page spreads it with its own classes.
 */
export function PageSheetRow({ children, className, ...rest }: ComponentProps<"nav">) {
  const { row } = useContext(SlotContext);
  return row
    ? createPortal(
        <nav className={cn("flex min-h-hit items-center gap-xs", className)} {...rest}>
          {children}
        </nav>,
        row,
      )
    : null;
}

/**
 * The controls at the trailing end of a page's second row, again at the bar's trailing end, as a
 * capsule before the page's own, for when the row shares the bar's one row on a wide page: there
 * the row stands between the name and the controls, and its trailing end would be its middle. The
 * row hides its own copy then (`page-sheet-row-own`), so one set shows at a time.
 */
export function PageSheetRowTrail({ children }: { children: ReactNode }) {
  const { rowTrail, paged } = useContext(SlotContext);
  return rowTrail
    ? createPortal(<div className={paged ? BAR_ROW : BAR_CAPSULE}>{children}</div>, rowTrail)
    : null;
}

/**
 * A bar fixed at the sheet's foot, beneath the page as it scrolls, for the page's main action at
 * its trailing end, as a dialog's Save stands: a page renders this anywhere in its content, and what it holds stays in reach for as long as the
 * page is open. A page that renders none has no footer.
 */
export function PageSheetFooter({ children, ...rest }: ComponentProps<"div">) {
  const { footer } = useContext(SlotContext);
  return footer
    ? createPortal(
        <div className="flex min-h-hit flex-wrap items-center justify-end gap-sm" {...rest}>
          {children}
        </div>,
        footer,
      )
    : null;
}

const actionClasses =
  "bar-float text-label-sm pointer-events-auto inline-flex h-hit-sm shrink-0 items-center gap-xs rounded-pill px-control-x-sm text-ink-1";
/** The one action that leads the toolbar (the chat's New chat): the tinted glass, as a primary button. */
const leadingClasses = "button-primary glass-tinted glass-edge press";

/**
 * A labeled control for the toolbar: a glyph and a word in a capsule of the bar's glass, or,
 * `primary`, in the tinted glass of the one action that leads.
 */
export function PageSheetAction({
  className,
  type = "button",
  primary = false,
  ...rest
}: ComponentProps<"button"> & { primary?: boolean }) {
  return (
    <button
      type={type}
      className={cn(actionClasses, primary && leadingClasses, focusRing, className)}
      {...rest}
    />
  );
}

/** The same control as a link, for an action that goes somewhere: a file, another site. */
export function PageSheetActionLink({ className, ...rest }: ComponentProps<"a">) {
  return <a className={cn(actionClasses, focusRing, className)} {...rest} />;
}

/**
 * A round glyph button in the sheet's top corner: the bar's glass glyph button, taking presses
 * where the bar floating over the page lets them through. The group shares one glass surface.
 */
export function PageSheetButton({ className, ...rest }: GlyphButtonProps) {
  return <GlyphButton variant="glass" className={cn("pointer-events-auto", className)} {...rest} />;
}

/**
 * The scroller of the sheet on top, or null with none up: where to look for what a reader is
 * acting on by id, since a sura's sheet over a results page shares its verses' ids with the
 * results beneath. Levels render in order, so the top is the last open sheet not stepped back.
 */
export function topSheetBody(): HTMLElement | null {
  const open = document.querySelectorAll<HTMLElement>(
    '.page-sheet[data-open="true"]:not([data-receded="true"])',
  );
  return open[open.length - 1]?.querySelector<HTMLElement>("[data-sheet-body]") ?? null;
}

/**
 * Whether this is inside a page sheet, so a wait shared with pages outside one (a route's loading
 * screen) can take the sheet's one place for waits instead of its own.
 */
export function useInPageSheet() {
  return useContext(SlotContext).inside;
}

/**
 * What a page shows while it loads inside the sheet: the tracing star, centered in the sheet. It
 * is drawn in the sheet's own frame, under the bar, rather than in the page, so nothing in the page
 * (a page sliding in, a box that places what it holds) can move it off the center. The wait is
 * said by the sheet's or the dock's status region; the star speaks only where neither is there.
 */
export function PageSheetProgress() {
  const { main } = useContext(SlotContext);
  const hold = useContext(WaitContext);
  useHoldWait(hold, true);
  const star = (
    <div className="page-sheet-loading">
      <ThinkingStar announce={!hold} />
    </div>
  );
  return main ? createPortal(star, main) : star;
}
