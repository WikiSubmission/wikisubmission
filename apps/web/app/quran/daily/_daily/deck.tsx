"use client";

import {
  Button,
  ChevronGlyph,
  CloseGlyph,
  cn,
  focusRing,
  GlyphButton,
  HStack,
  RepeatGlyph,
  SparkleGlyph,
  Text,
  VStack,
} from "@ws/ui";
import type { StaticImageData } from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  type CSSProperties,
  type PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { CoverImage } from "../../../../components/cover-image";
import { Fold } from "../../../../components/fold";
import { readVersesAhead, StudyVerse } from "../../../../components/study-verse";
import { DAILY } from "../../../../content/daily";
import {
  type Card as CardData,
  DECK_PARAM,
  type DeckCard,
  type DeckMove,
  deckQuery,
  deckStart,
  deeperKey,
  stepDeck,
} from "../../../../lib/daily/cards";
import { holdTabs, openOverlay } from "../../../../lib/reader/overlay";
import { Failed, Waiting } from "./states";
import "./deck.css";

/**
 * Whether the deck is open, from the address's `?cards`, and the ways to open and close it. The
 * address changes through the browser's own history, so the page beneath keeps its state (the day
 * chosen, the month shown). Opened from the page, the deck is a step in the history, so the
 * browser's Back closes it as the close button does; arrived at open (a link, a reload), there is
 * no step to go back to, so closing replaces the address through the router, and the deck is
 * never left behind.
 */
export function useDeck() {
  const params = useSearchParams();
  const path = usePathname();
  const router = useRouter();
  const open = params.has(DECK_PARAM);
  const pushed = useRef(false);
  if (!open) pushed.current = false;
  const show = useCallback(() => {
    pushed.current = true;
    window.history.pushState(null, "", `${path}${deckQuery(window.location.search, true)}`);
  }, [path]);
  const close = useCallback(() => {
    if (pushed.current) window.history.back();
    else router.replace(`${path}${deckQuery(window.location.search, false)}`, { scroll: false });
    pushed.current = false;
  }, [path, router]);
  return { open, show, close };
}

/** The cover the deck opens on: the day's painting, its title and its passage. */
export interface DeckArt {
  picture: StaticImageData | undefined;
  title: string;
  line: string;
}

/** Nothing to listen to: whether the page is in a browser never changes. */
const never = () => () => {};

/** How far a card is dragged before letting go moves on, as a share of its width. */
const FLING = 0.28;
/** How far a press may wander and still count as a tap that turns the card. */
const TAP = 6;
/** How many cards stand in the stack behind the one in hand. */
const BEHIND = 2;
/** Pixels of pull to a degree of lean. */
const TILT = 24;

/** An answer short enough to stand at the heading's size; a longer one reads at the lead's. */
const SHORT_ANSWER = 140;

/** The card's answer's font, its deeper answers set at it too: the heading's where it is short. */
const answerFont = (answer: string) => (answer.length <= SHORT_ANSWER ? "heading" : "lead");

/** The verses an answer rests on, each the reader's own verse card, as Learn sets its verses. */
function VerseCards({ keys }: { keys: readonly string[] }) {
  if (!keys.length) return null;
  return (
    <VStack spacing="sm" role="group" aria-label={DAILY.verses}>
      {keys.map((k) => (
        <StudyVerse key={k} verseKey={k} />
      ))}
    </VStack>
  );
}

/**
 * What follows the answer, in one row: Ask, the card's question put to SubmissionAI in its sheet
 * over the deck (lowering it returns to the same card on the same side), then Verses in the glass
 * with its chevron leading, the reader's own verse cards folded until it is pressed, when they
 * drop open beneath the row and the chevron turns up. They open once their text is read (read
 * ahead as the card came into the hand, so rarely waited on), never as bare keys that fill in.
 */
function AnswerActions({ question, keys }: { question: string; keys: readonly string[] }) {
  const [open, setOpen] = useState(false);
  const toggle = () => {
    if (open) setOpen(false);
    else void readVersesAhead(keys).then(() => setOpen(true));
  };
  return (
    <VStack spacing="sm">
      <HStack spacing="sm" wrap>
        <Button variant="glass" onClick={() => openOverlay({ kind: "chat" }, question)}>
          <SparkleGlyph />
          {DAILY.ask}
        </Button>
        {keys.length ? (
          <Button variant="glass" aria-expanded={open} onClick={toggle}>
            <ChevronGlyph direction="down" className={cn(open && "rotate-180")} />
            {DAILY.seeVerses(keys.length)}
          </Button>
        ) : null}
      </HStack>
      {open ? <VerseCards keys={keys} /> : null}
    </VStack>
  );
}

/**
 * A deeper question as a fold in the accent (`Fold`), its chevron after its last word so the words
 * line up with the answer's, pointing on while folded and turned down once open. Quieter than the glass of Verses, so the one control in the glass stands apart:
 * pressed, its answer, at the card's answer's size, settles open close beneath it on the card itself,
 * its verses with it, and pressed again they fold.
 */
function Deeper({
  card,
  font,
  open,
  onToggle,
}: {
  card: CardData;
  /** The card's own answer's font, so every answer on the back reads at one size. */
  font: ReturnType<typeof answerFont>;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <Fold title={card.front} color="accent" weight="semibold" open={open} onToggle={onToggle}>
      <VStack spacing="sm">
        <Text font={font} color="primary">
          {card.back}
        </Text>
        {open ? <VerseCards keys={card.verses} /> : null}
      </VStack>
    </Fold>
  );
}

/**
 * A card's front: the day's painting filling it, darkened toward its foot as the day's cover is,
 * and the question over it at the title's size; a small turn glyph in its corner says it turns.
 * A card behind the one in hand shows its painting alone, so no question shows through the gap as
 * the card in hand turns.
 */
function Front({
  card,
  art,
  held,
}: {
  card: DeckCard;
  art: DeckArt | null;
  /** The card in hand; those behind it are the deck, their painting alone. */
  held: boolean;
}) {
  if (!held)
    return art?.picture ? (
      <span className="deck-front-picture" aria-hidden>
        <CoverImage
          src={art.picture}
          sizes="(min-width: 640px) 28rem, 90vw" // tokens-allow: a responsive image hint for the browser, not a visual value
        />
      </span>
    ) : null;
  return (
    <>
      {art?.picture ? (
        <span className="deck-front-picture" aria-hidden>
          <CoverImage
            src={art.picture}
            sizes="(min-width: 640px) 28rem, 90vw" // tokens-allow: a responsive image hint for the browser, not a visual value
          />
        </span>
      ) : null}
      <span className="deck-front-words">
        {art ? (
          <Text as="span" font="label-sm" weight="semibold" color="secondary">
            {art.title}
          </Text>
        ) : null}
        <Text as="span" font="title" color="primary" className="text-balance">
          {card.front}
        </Text>
      </span>
      <span className="deck-front-turn" aria-hidden>
        <RepeatGlyph />
      </span>
    </>
  );
}

/**
 * A card's back, on the card's own solid surface: the question kept small at its head so the
 * answer reads in its place, the answer at the heading's size where it is short, then Ask beside
 * Verses (`AnswerActions`), then its deeper questions, each in the accent dropping its own
 * answer open beneath it. A long back scrolls inside the card, so the card keeps its size in the
 * stack.
 */
function Back({
  card,
  open,
  onToggle,
}: {
  card: DeckCard;
  /** Whether the deeper question at a place is dropped open. */
  open: (question: number) => boolean;
  onToggle: (question: number) => void;
}) {
  // The card in hand reads its verses, and its deeper questions', before it is turned, so each
  // fold over them opens on the verses whole.
  useEffect(() => {
    void readVersesAhead([...card.verses, ...card.deeper.flatMap((d) => d.verses)]);
  }, [card]);
  return (
    <VStack spacing="md" className="deck-back-body">
      <Text font="label-sm" weight="semibold" color="tertiary">
        {card.front}
      </Text>
      <Text font={answerFont(card.back)} color="primary">
        {card.back}
      </Text>
      <AnswerActions question={card.front} keys={card.verses} />
      {card.deeper.length ? (
        // A hairline sets the deeper questions apart from the card's own answer and its actions.
        <VStack spacing="sm" className="border-t border-hairline-1 pt-md">
          {card.deeper.map((d, i) => (
            <Deeper
              key={d.front}
              card={d}
              font={answerFont(card.back)}
              open={open(i)}
              onToggle={() => onToggle(i)}
            />
          ))}
        </VStack>
      ) : null}
    </VStack>
  );
}

/**
 * Whether a sheet the reader raised stands over the deck (the chat Ask opens): the keys are then
 * the sheet's, so typing in the chat never turns a card and Escape lowers the sheet, not the deck.
 */
const covered = () =>
  !!document.querySelector('.page-sheet[data-open="true"]:not([data-level="0"])');

/** Keys a focused control answers itself: Space and Enter press it, so the deck leaves them. */
const ownsKeys = (target: EventTarget | null) =>
  target instanceof Element && !!target.closest("button, a, input, textarea, select");

/**
 * The deck, over the page beneath the site's navbar, which stays in use above it, on the day's
 * painting blurred and darkened behind everything, as the challenge's result stood: the way out
 * and a segment a card across the top; the cards as a stack, the one in hand at the front with the
 * next two showing behind it; and the foot, Previous, the one action that leads (Show answer, then
 * Next, Done on the last card) and Next.
 *
 * The card turns over on its vertical axis over `turn` when tapped, its front the painting with
 * the question and its back the answer on the card's solid surface. Moved on, the card in hand
 * slides off to the leading side, turning a little as a card thrown aside does, and the next rises
 * from the stack; going back brings it in again. A card can be dragged sideways and let go to move
 * on, following the pointer as it goes. The arrow keys step and Space turns the card, then steps
 * on. Under Reduce Motion the faces cross fade and the cards change in place. Nothing is kept and
 * nothing is sent: the cards come with the day. `cards` is undefined while the day is read.
 */
export function Deck({
  label,
  art,
  cards,
  onRetry,
  onClose,
}: {
  label: string;
  art: DeckArt | null;
  cards: DeckCard[] | undefined | "failed";
  onRetry: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  // Drawn only in the browser, after hydration: the server draws nothing, so a deck opened by the
  // address (`?cards`) would not match the server's page if the first render drew it.
  const inBrowser = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const [place, setPlace] = useState(deckStart);
  /** How far the card in hand is dragged, in pixels; null when it is not held. */
  const [drag, setDrag] = useState<number | null>(null);
  const press = useRef<{ x: number; y: number; id: number; width: number; moved: boolean } | null>(
    null,
  );
  const leave = useRef(onClose);
  leave.current = onClose;
  const closing = useRef(false);
  /** Where the navbar ends, so the deck starts beneath it. */
  const [below, setBelow] = useState(0);
  const deck = Array.isArray(cards) && cards.length ? cards : null;
  const count = deck?.length ?? 0;
  const turned = place.turned.has(place.at);
  const last = place.at === count - 1;

  const move = useCallback(
    (m: DeckMove) => {
      if (m === "next" && place.at === count - 1) return leave.current();
      setPlace((p) => stepDeck(p, m, count));
    },
    [place.at, count],
  );
  const moveRef = useRef(move);
  moveRef.current = move;
  const turnedRef = useRef(turned);
  turnedRef.current = turned;

  useEffect(() => {
    const measure = () => {
      const bar = document.querySelector("nav[aria-label='Primary']")?.closest("header");
      setBelow(Math.max(0, bar?.getBoundingClientRect().bottom ?? 0));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  // Escape closes it, unless a sheet over it takes the key first; the arrows step and Space turns.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || covered()) return;
      if (e.key === "Escape") {
        if (document.querySelector("dialog:modal")) return;
        e.preventDefault();
        leave.current();
        return;
      }
      const step = e.key === "ArrowRight" ? "next" : e.key === "ArrowLeft" ? "previous" : null;
      if (step) {
        e.preventDefault();
        moveRef.current(step);
        return;
      }
      if (e.key === " " && !ownsKeys(e.target)) {
        e.preventDefault();
        moveRef.current(turnedRef.current ? "next" : "turn");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const d = dialog.current;
    if (!inBrowser || !d) return;
    // The chat raised over it lowers back into it, so the dock offers no tabs to leave by.
    const release = holdTabs();
    if (!d.open) {
      // Not modal: the navbar above it stays in use.
      d.show();
      // The deck itself takes the focus, not its close button, so no control is ringed before
      // it is touched.
      d.focus();
    }
    return () => {
      release();
      closing.current = true;
      d.close();
    };
  }, [inBrowser]);

  // The card in hand follows a sideways drag; let go past `FLING` of its width it moves on, short
  // of it it settles back; a press that hardly moves is a tap, which turns it. A press on a
  // control on the back (a verse, a deeper question, Ask) is the control's.
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as Element).closest("a, button:not(.deck-turn)")) return;
    press.current = {
      x: e.clientX,
      y: e.clientY,
      id: e.pointerId,
      width: e.currentTarget.offsetWidth,
      moved: false,
    };
  };
  const onMovePointer = (e: PointerEvent<HTMLDivElement>) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    const dx = e.clientX - p.x;
    if (!p.moved) {
      // Up and down is the back's own scroll; only a sideways pull takes the card.
      if (Math.abs(dx) < TAP || Math.abs(dx) < Math.abs(e.clientY - p.y)) return;
      p.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    setDrag(dx);
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const p = press.current;
    press.current = null;
    if (!p || p.id !== e.pointerId) return;
    if (!p.moved) {
      // The back is read, and its verses selected, so a tap on it turns nothing; the front turns.
      const on = e.target as Element;
      if (!on.closest("a, button:not(.deck-turn), .deck-back")) move("turn");
      return;
    }
    const dx = e.clientX - p.x;
    setDrag(null);
    if (Math.abs(dx) < p.width * FLING) return;
    if (dx < 0) move("next");
    else move("previous");
  };
  const onCancel = () => {
    press.current = null;
    setDrag(null);
  };

  // On the body, so no section of the page holds it beneath the navbar in its own stacking.
  if (!inBrowser) return null;
  return createPortal(
    <dialog
      ref={dialog}
      className="deck appearance-dark"
      aria-label={label}
      tabIndex={-1}
      style={{ top: below }}
      // Closed by the browser itself, not by the page: the page follows.
      onClose={() => {
        if (!closing.current) leave.current();
      }}
    >
      {art?.picture ? (
        <span className="deck-backdrop" aria-hidden>
          <CoverImage
            src={art.picture}
            sizes="50vw" // tokens-allow: a responsive image hint for the browser, not a visual value
          />
        </span>
      ) : null}
      <div className="deck-top">
        <GlyphButton variant="glass" aria-label={DAILY.close} onClick={() => leave.current()}>
          <CloseGlyph />
        </GlyphButton>
        {deck ? (
          <div className="deck-progress" role="img" aria-label={DAILY.cardOf(place.at + 1, count)}>
            {deck.map((c, i) => (
              <span
                key={c.front}
                className="deck-segment"
                data-state={i < place.at ? "seen" : i === place.at ? "now" : undefined}
              />
            ))}
          </div>
        ) : null}
      </div>
      <div className="deck-stage">
        {cards === "failed" ? (
          <div className="deck-note">
            <Failed retry={onRetry} />
          </div>
        ) : cards === undefined ? (
          <div className="deck-note">
            <Waiting />
          </div>
        ) : deck ? (
          <div className="deck-stack">
            {deck
              .map((card, i) => ({ card, i }))
              .reverse()
              .map(({ card, i }) => {
                const offset = i - place.at;
                // Cards gone by wait off to the leading side; only the stack's first few are drawn.
                if (offset < -1 || offset > BEHIND + 1) return null;
                const held = offset === 0;
                const side = place.turned.has(i);
                const style =
                  held && drag !== null
                    ? ({
                        "--deck-drag": `${drag}px`,
                        // A card pulled aside leans with the pull, as one held at its foot does.
                        "--deck-tilt": `${drag / TILT}deg`,
                      } as CSSProperties)
                    : undefined;
                return (
                  <div
                    key={card.front}
                    className="deck-card"
                    data-offset={Math.max(-1, Math.min(offset, BEHIND + 1))}
                    data-held={held || undefined}
                    data-dragging={held && drag !== null ? true : undefined}
                    data-turned={side || undefined}
                    aria-hidden={!held}
                    inert={!held}
                    style={style}
                    {...(held
                      ? {
                          onPointerDown: onDown,
                          onPointerMove: onMovePointer,
                          onPointerUp: onUp,
                          onPointerCancel: onCancel,
                        }
                      : {})}
                  >
                    <div className="deck-card-turn">
                      <button
                        type="button"
                        className={cn("deck-face deck-front deck-turn", focusRing)}
                        inert={side}
                        aria-label={`${card.front} ${DAILY.showAnswer}`}
                        // The tap is the pointer handlers'; a key press on the focused face turns it.
                        onClick={(e) => {
                          if (e.detail === 0) move("turn");
                        }}
                      >
                        <Front card={card} art={art} held={held} />
                      </button>
                      <div className="deck-face deck-back card-surface" inert={!side}>
                        {held || side ? (
                          <Back
                            card={card}
                            open={(q) => place.deeper.has(deeperKey(i, q))}
                            onToggle={(q) => move({ deeper: q })}
                          />
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        ) : (
          <div className="deck-note">
            <Text font="body">{DAILY.noCards}</Text>
          </div>
        )}
      </div>
      {deck ? (
        <div className="deck-foot">
          <GlyphButton
            variant="glass"
            aria-label={DAILY.previous}
            disabled={place.at === 0}
            onClick={() => move("previous")}
          >
            <ChevronGlyph direction="back" />
          </GlyphButton>
          <Button
            variant="primary"
            size="large"
            className="deck-lead"
            onClick={() => move(turned ? "next" : "turn")}
          >
            {turned ? (last ? DAILY.done : DAILY.next) : DAILY.showAnswer}
          </Button>
          <GlyphButton
            variant="glass"
            aria-label={last ? DAILY.done : DAILY.next}
            onClick={() => move("next")}
          >
            <ChevronGlyph />
          </GlyphButton>
        </div>
      ) : null}
    </dialog>,
    document.body,
  );
}
