"use client";

import { DockAccessory, PAIR_OF } from "@ws/reader";
import {
  Button,
  CheckGlyph,
  CloseGlyph,
  CopyGlyph,
  cn,
  DocumentGlyph,
  GlyphButton,
  ShareGlyph,
  Sheet,
  SparkleGlyph,
  Text,
  TextArea,
} from "@ws/ui";
import {
  createContext,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { aiConfigured } from "../../lib/ai";
import { beginVerseChat } from "../../lib/ai/chat-session";
import { useOverlay } from "../../lib/reader/overlay";
import { type ChosenVerse, selectionQuestion, selectionText } from "../../lib/reader/selection";
import { useNoteVerses } from "../history/history";
import { useSheetMenu } from "./sheet-menu";

/** How long the bar says what a copy did before it gives the count again. */
const SAID = 1600;

interface Selection {
  selecting: boolean;
  /** The chosen verses' words by key. */
  chosen: ReadonlyMap<string, string>;
  /** Starts choosing, with a verse already chosen where one asked for it. */
  start: (first?: ChosenVerse) => void;
  toggle: (verse: ChosenVerse) => void;
  end: () => void;
  /** A verse on the page that can be chosen, for as long as its check is shown. */
  offer: (verse: ChosenVerse) => () => void;
  /** Shows words as plain text in the sheet's one Text sheet (`PlainText`). */
  read: (text: string) => void;
}

const SelectionContext = createContext<Selection | null>(null);

/** The sheet's choosing of verses, where the sheet has one (`VerseSelection`). */
export const useVerseSelection = () => useContext(SelectionContext);

/**
 * Select verses in the sheet's menu, for a page whose verses can be chosen (`cards`): a sura in
 * any mode, a sura raised as a sheet, a results page. A page that turns to verses that cannot be
 * chosen ends the choosing.
 */
export function useSelectItem(cards: boolean) {
  const selection = useVerseSelection();
  const end = selection?.end;
  useEffect(() => {
    if (!cards) end?.();
  }, [cards, end]);
  useSheetMenu(
    "select",
    selection && cards && !selection.selecting
      ? [
          {
            id: "select",
            title: "Select verses",
            glyph: <CheckGlyph aria-hidden />,
            onSelect: () => selection.start(),
          },
        ]
      : [],
  );
}

/** What a press inside it chooses while verses are being chosen. */
const CHOOSABLE = '.verse-card, article[data-kind="verse"], [data-choosable]';

/**
 * Choosing verses in a sheet, as Photos chooses pictures: started from the sheet's menu (Select
 * verses, on a sura in any mode and on a results page), each verse's actions give way to its
 * check (in Reading, its highlight) and a press anywhere on the verse chooses it rather than following a link or selecting its
 * words. A bar above the dock's capsule says how many are chosen and offers what can be done with them
 * together: Copy, Share, Text and Ask, in the book's order whatever the order they were chosen in
 * (`selectionText`). Each sheet keeps its own, and a new page in the sheet starts again.
 */
export function VerseSelection({ page, children }: { page: string; children: ReactNode }) {
  const [selecting, setSelecting] = useState(false);
  const [chosen, setChosen] = useState<ReadonlyMap<string, string>>(() => new Map());
  // The words shown as Text, held here rather than by the control that asked, so a verse's
  // floating actions in Reading can go while the sheet stays.
  const [reading, setReading] = useState<string | null>(null);
  const offered = useRef(new Map<string, string>());
  // Another page in the sheet ends the choosing. Decided while rendering, so no frame shows the
  // bar over the new page.
  const [seen, setSeen] = useState(page);
  if (seen !== page) {
    setSeen(page);
    setSelecting(false);
    setChosen(new Map());
  }

  const start = useCallback((first?: ChosenVerse) => {
    setChosen(new Map(first ? [[first.key, first.text]] : []));
    setSelecting(true);
  }, []);
  const end = useCallback(() => {
    setSelecting(false);
    setChosen(new Map());
  }, []);
  const toggle = useCallback((verse: ChosenVerse) => {
    setChosen((was) => {
      const next = new Map(was);
      if (next.has(verse.key)) next.delete(verse.key);
      else next.set(verse.key, verse.text);
      return next;
    });
  }, []);
  const offer = useCallback((verse: ChosenVerse) => {
    offered.current.set(verse.key, verse.text);
    return () => {
      offered.current.delete(verse.key);
    };
  }, []);
  const value = useMemo(
    () => ({ selecting, chosen, start, toggle, end, offer, read: setReading }),
    [selecting, chosen, start, toggle, end, offer],
  );

  // A press on a verse while choosing chooses it, before the sheet follows a link inside it.
  const choose = (e: MouseEvent) => {
    if (!selecting || !(e.target instanceof Element)) return;
    if (e.target.closest("[data-select-toggle]")) return;
    // A verse in Reading has no check of its own: the press chooses it by its words, offered as
    // the page reads them (`ReadingActions`), whether on its number or its text.
    const prose = e.target.closest<HTMLElement>(".book-verse");
    // In a text set beside the book the verse is named by the one it stands for.
    const key = prose ? prose.id || prose.getAttribute(PAIR_OF) || "" : "";
    const words = prose ? offered.current.get(key) : undefined;
    if (prose && words !== undefined) {
      e.preventDefault();
      e.stopPropagation();
      toggle({ key, text: words });
      return;
    }
    const check = e.target
      .closest(CHOOSABLE)
      ?.querySelector<HTMLButtonElement>("[data-select-toggle]");
    if (!check) return;
    e.preventDefault();
    e.stopPropagation();
    check.click();
  };

  return (
    <SelectionContext.Provider value={value}>
      <div className="contents" onClickCapture={choose}>
        {children}
      </div>
      {selecting ? (
        <SelectionBar
          chosen={chosen}
          onAll={() => {
            const all = offered.current;
            setChosen(chosen.size === all.size ? new Map() : new Map(all));
          }}
          all={chosen.size > 0 && chosen.size === offered.current.size}
          onDone={end}
          onRead={setReading}
        />
      ) : null}
      <PlainText open={reading !== null} text={reading ?? ""} onClose={() => setReading(null)} />
    </SelectionContext.Provider>
  );
}

/**
 * A verse's check while verses are being chosen, in place of its actions: empty, or filled in the
 * accent once chosen, as a switch that is on. Nothing while nothing is being chosen.
 */
export function SelectToggle({ verseKey, text }: { verseKey: string; text: string }) {
  const selection = useVerseSelection();
  const offer = selection?.offer;
  const shown = Boolean(selection?.selecting);
  useEffect(
    () => (offer && shown ? offer({ key: verseKey, text }) : undefined),
    [offer, shown, verseKey, text],
  );
  if (!selection?.selecting) return null;
  const on = selection.chosen.has(verseKey);
  return (
    <GlyphButton
      data-select-toggle=""
      aria-pressed={on}
      aria-label={`Verse ${verseKey}`}
      onClick={() => selection.toggle({ key: verseKey, text })}
    >
      <span
        className={cn(
          "flex size-icon-md items-center justify-center rounded-pill border",
          on ? "border-transparent bg-tinted" : "border-hairline-2",
        )}
      >
        {on ? <CheckGlyph color="on-tile" /> : null}
      </span>
    </GlyphButton>
  );
}

/** The count, or for a moment what a copy did. */
const countOf = (n: number) => (n === 1 ? "1 verse" : `${n} verses`);

function SelectionBar({
  chosen,
  all,
  onAll,
  onDone,
  onRead,
}: {
  chosen: ReadonlyMap<string, string>;
  /** Every verse on the page is chosen: the way to choose them all lets them all go. */
  all: boolean;
  onAll: () => void;
  onDone: () => void;
  onRead: (text: string) => void;
}) {
  const overlay = useOverlay();
  const noteVerses = useNoteVerses();
  const [said, setSaid] = useState<string | null>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const verses = [...chosen].map(([key, text]) => ({ key, text }));
  const text = selectionText(verses);
  const none = verses.length === 0;
  const say = (words: string) => {
    setSaid(words);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setSaid(null), SAID);
  };
  // Every verse chosen and then used is one looked at, in the history each as its own.
  const used = () => noteVerses(verses.map((v) => v.key));
  const copy = async () => {
    used();
    try {
      await navigator.clipboard.writeText(text);
      say("Copied");
    } catch {
      say("Could not copy");
    }
  };
  // The words alone, as Copy takes them: the system's share sheet where there is one.
  const share = async () => {
    used();
    const how = await shareWords(text);
    if (how !== "shared") say(how === "copied" ? "Copied" : "Could not copy");
  };
  return (
    <>
      {/* Above the capsule, where the steps to the neighboring suras stand while nothing is chosen. */}
      <DockAccessory>
        <div
          role="toolbar"
          aria-label="Chosen verses"
          data-choosing=""
          className="flex w-full flex-col gap-xs"
        >
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-xs">
            <Button variant="glass" className="justify-self-start" onClick={onDone}>
              Done
            </Button>
            <Text
              as="span"
              font="subhead"
              aria-live="polite"
              className="bar-float inline-flex h-hit-sm items-center rounded-pill px-control-x-sm tabular-nums"
            >
              {said ?? countOf(verses.length)}
            </Text>
            <Button variant="glass" className="justify-self-end" onClick={onAll}>
              {all ? "Deselect All" : "Select All"}
            </Button>
          </div>
          <div className={cn("grid gap-xs", aiConfigured ? "grid-cols-4" : "grid-cols-3")}>
            <Button variant="glass" disabled={none} onClick={copy}>
              <CopyGlyph aria-hidden />
              Copy
            </Button>
            <Button variant="glass" disabled={none} onClick={share}>
              <ShareGlyph aria-hidden />
              Share
            </Button>
            <Button
              variant="glass"
              aria-haspopup="dialog"
              disabled={none}
              onClick={() => {
                used();
                onRead(text);
              }}
            >
              <DocumentGlyph aria-hidden />
              Text
            </Button>
            {aiConfigured ? (
              <Button
                variant="glass"
                aria-label="Ask SubmissionAI"
                disabled={none}
                onClick={() => {
                  used();
                  // One verse is the chat's subject, its card and its questions; several, a question.
                  const [only] = verses;
                  if (verses.length === 1 && only) {
                    beginVerseChat(only.key);
                    overlay.open({ kind: "chat" });
                  } else {
                    overlay.open({ kind: "chat" }, selectionQuestion(verses.map((v) => v.key)));
                  }
                  onDone();
                }}
              >
                <SparkleGlyph aria-hidden />
                Ask
              </Button>
            ) : null}
          </div>
        </div>
      </DockAccessory>
    </>
  );
}

/**
 * Words shared as they are, as Copy takes them: the system's share sheet where the browser has
 * one, else copied. Dismissing the share sheet is not a failure worth a word.
 */
export async function shareWords(text: string): Promise<"shared" | "copied" | "refused"> {
  if (typeof navigator.share === "function") {
    await navigator.share({ text }).catch(() => {});
    return "shared";
  }
  try {
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "refused";
  }
}

/**
 * Showing words as Text: through the sheet's own Text sheet where verses can be chosen, else a
 * sheet of the caller's own (`sheet`, to render), as on a sura raised over a page outside the
 * reader.
 */
export function useTextSheet(): { read: (text: string) => void; sheet: ReactNode } {
  const selection = useVerseSelection();
  const [text, setText] = useState<string | null>(null);
  if (selection) return { read: selection.read, sheet: null };
  return {
    read: setText,
    sheet: <PlainText open={text !== null} text={text ?? ""} onClose={() => setText(null)} />,
  };
}

/** A verse's Share, among its actions: its words as Copy takes them, said for a moment when copied. */
export function ShareVerse({ text, verseKey }: { text: string; verseKey: string }) {
  const noteVerses = useNoteVerses();
  const [result, setResult] = useState<"copied" | "refused" | null>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const share = async () => {
    noteVerses([verseKey]);
    const how = await shareWords(text);
    if (how === "shared") return;
    setResult(how);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setResult(null), SAID);
  };
  const label = result === "copied" ? "Copied" : result === "refused" ? "Could not copy" : "Share";
  return (
    <GlyphButton
      aria-label={result ? label : `Share verse ${verseKey}`}
      title={label}
      onClick={() => void share()}
    >
      {result === "copied" ? (
        <CheckGlyph color="accent" />
      ) : result === "refused" ? (
        <CloseGlyph color="danger" />
      ) : (
        <ShareGlyph />
      )}
    </GlyphButton>
  );
}

/**
 * The chosen verses as plain text in a field, to select, mark up or change as the reader likes;
 * nothing is kept once it closes.
 */
function PlainText({ open, text, onClose }: { open: boolean; text: string; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Text">
      {/* Keyed by the words, so a new choice opens on them rather than on the last edit. */}
      {open ? (
        <TextArea key={text} defaultValue={text} rows={16} aria-label="Text" spellCheck={false} />
      ) : null}
    </Sheet>
  );
}

/**
 * A verse set in a list rather than on a card (the verse a search names, a passage's verse):
 * while verses are being chosen, its check stands before it and a press anywhere on it chooses it.
 */
export function Choosable({
  verseKey,
  text,
  children,
}: {
  verseKey: string;
  /** Its words as copied, without marks. */
  text: string;
  children: ReactNode;
}) {
  const selection = useVerseSelection();
  if (!selection?.selecting) return <>{children}</>;
  return (
    <div data-choosable="" className="flex items-start gap-xs rounded-card">
      <SelectToggle verseKey={verseKey} text={text} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
