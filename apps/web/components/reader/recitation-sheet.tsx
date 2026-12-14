"use client";

import { isTranslation } from "@ws/quran";
import { DockMark } from "@ws/reader";
import {
  Artwork,
  BackwardGlyph,
  BookGlyph,
  CloseGlyph,
  cn,
  ForwardGlyph,
  focusRing,
  GlyphButton,
  HStack,
  LyricsGlyph,
  MediaStage,
  Meter,
  PlayButton,
  PlayerToggle,
  RepeatGlyph,
  Sheet,
  SheetButton,
  Text,
  VStack,
} from "@ws/ui";
import { cover } from "@ws/ui/covers";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { languageLabel, languageMark, shortName } from "../../lib/quran/recitations";
import { readerStateFrom, verseHref } from "../../lib/reader/href";
import { useAddressSearch } from "../../lib/reader/overlay";
import { quranQuery } from "../../lib/reader/params";
import { useNoteVerse } from "../history/history";
import { useRecitation } from "./recitation";
import { ReciterMenu } from "./reciter-menu";

/**
 * A sura's verses as the player shows them: in the reader's translation, with the Arabic beneath
 * each where the reader has it on or the reciter recites it, and the translation a reciter recites
 * in beneath each where it is not the reader's own (`also`).
 */
interface SuraText {
  title: string;
  dir: "ltr" | "rtl";
  /** The reader's translation's language; absent from an answer kept from before it was sent. */
  lang?: string;
  alsoDir?: "ltr" | "rtl";
  alsoLang?: string;
  verses: Array<{ verse: number; text: string; arabic?: string; also?: string }>;
}

/**
 * The Quran's content version, as the offline packs name it (`/api/packs`): it moves with every
 * correction to a verse, so a sura asked under it is never an older text kept by the browser or
 * this tab. Asked at most once a minute; "" where it cannot be read, which asks as before.
 */
let version: { at: number; value: Promise<string> } | null = null;
const VERSION_MS = 60_000;
function quranVersion(): Promise<string> {
  if (version && Date.now() - version.at < VERSION_MS) return version.value;
  const value = fetch("/api/packs")
    .then((r) =>
      r.ok ? (r.json() as Promise<{ packs: Array<{ id: string; version: string }> }>) : null,
    )
    .then((m) => m?.packs.find((p) => p.id === "quran")?.version ?? "")
    .catch(() => "");
  version = { at: Date.now(), value };
  return value;
}

/**
 * The suras' texts this tab has read, by sura, languages and content version, so a sura read
 * again shows at once and a corrected one is read afresh. The fewest a long session needs: the
 * oldest goes past `KEPT`.
 */
const read = new Map<string, Promise<SuraText | null>>();
const KEPT = 12;

function suraText(
  chapter: number,
  primary: string,
  arabic: boolean,
  also: string | undefined,
): Promise<SuraText | null> {
  return quranVersion().then((v) => {
    const key = `${chapter}:${primary}:${arabic}:${also ?? ""}:${v}`;
    let held = read.get(key);
    if (!held) {
      held = fetch(
        `/api/sura?chapter=${chapter}&t=${primary}${arabic ? "&arabic=1" : ""}${also ? `&also=${also}` : ""}${v ? `&v=${encodeURIComponent(v)}` : ""}`,
      )
        .then((r) => (r.ok ? (r.json() as Promise<SuraText>) : null))
        .catch(() => null);
      // A failure is not kept, so the next opening asks again.
      void held.then((t) => {
        if (!t) read.delete(key);
      });
      read.set(key, held);
      while (read.size > KEPT) {
        const oldest = read.keys().next().value;
        if (oldest === undefined) break;
        read.delete(oldest);
      }
    }
    return held;
  });
}

/** The sura's painting, or its stand-in where none is made yet. */
const coverOf = (chapter: number) => cover("sura", chapter)?.src;

/**
 * The recitation's full player, as the app's Now Playing: over the page in the one sheet at its full
 * height, lowered by its chevron or a pull. At its head the sura's painting with the verse playing
 * and the sura's name. Beneath, the sura's verses in the reader's translation, with the Arabic
 * beneath each only where the reader has it on, the one playing in the
 * first ink and the rest in the third, kept in view as it goes, each a press that recites from it;
 * or, with the verses off, the painting. Then how far through the sura it is, the verse before,
 * play or pause and the verse after, and at the foot the verses or the painting, the reciter (its
 * language's letters boxed, a menu of every recitation by language), Repeat the sura, and the sura
 * opened in the reader at the verse playing. The x stops the recitation.
 */
export function RecitationSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const recitation = useRecitation();
  const noteVerse = useNoteVerse();
  const router = useRouter();
  const [verses, setVerses] = useState(true);
  const current = recitation?.current;
  const reciter = recitation?.reciter;
  const [text, setText] = useState<SuraText | null>(null);
  const chapter = current?.chapter;
  // The reader's languages, as the address holds them, so the verses read as the page does.
  const languages = readerStateFrom(quranQuery(new URLSearchParams(useAddressSearch())));
  const { primary } = languages;
  // The words as they are recited stand beneath the reader's own: the Arabic under an Arabic
  // reciter, a Persian reciter's Persian, whatever the reader shows.
  const recited = reciter?.language;
  const arabic = languages.arabic || recited === "arabic";
  const also = recited && isTranslation(recited) && recited !== primary ? recited : undefined;

  useEffect(() => {
    if (!open || !chapter) return;
    let live = true;
    setText(null);
    void suraText(chapter, primary, arabic, also).then((t) => {
      if (live) setText(t);
    });
    return () => {
      live = false;
    };
  }, [open, chapter, primary, arabic, also]);

  if (!recitation || !current || !reciter) return null;
  const key = `${current.chapter}:${current.verse}`;
  const count = text?.verses.length ?? 0;
  const seed = `sura-${current.chapter}`;

  const openInReader = () => {
    const state = readerStateFrom(quranQuery(new URLSearchParams(window.location.search)));
    onClose();
    router.push(verseHref(state, current.chapter, current.verse));
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Now Playing"
      dismiss="lower"
      scroll="child"
      fill
      // Ends the recitation: the mini player goes and the sheet closes; the chevron only lowers it.
      actions={
        <SheetButton aria-label="Stop the recitation" onClick={recitation.stop}>
          <CloseGlyph />
        </SheetButton>
      }
    >
      <VStack spacing="md" className="min-h-0 flex-1">
        <HStack spacing="sm">
          <Artwork src={coverOf(current.chapter)} seed={seed} />
          <VStack spacing="xs" className="min-w-0 flex-1">
            <Text font="heading" className="truncate tabular-nums">
              Verse {key}
            </Text>
            <Text color="secondary" className="truncate">
              {text?.title ?? ""}
            </Text>
          </VStack>
        </HStack>
        <MediaStage>
          {verses ? (
            <Verses
              text={text}
              playing={current.verse}
              onPlay={(v) => {
                // A verse chosen to hear is one looked at.
                noteVerse(current.chapter, v);
                recitation.play(current.chapter, v);
              }}
            />
          ) : (
            <Artwork src={coverOf(current.chapter)} seed={seed} size="stage" />
          )}
        </MediaStage>
        <Meter
          label="Verses recited"
          value={current.verse - 1 + recitation.progress}
          max={Math.max(1, count)}
          surface="page"
          spoken={count ? `Verse ${current.verse} of ${count}` : `Verse ${current.verse}`}
        />
        <HStack spacing="lg" alignment="center" className="justify-center">
          <GlyphButton aria-label="The verse before" onClick={() => recitation.step(-1)}>
            <BackwardGlyph className="size-icon-lg" />
          </GlyphButton>
          <PlayButton
            playing={!recitation.paused}
            onClick={recitation.toggle}
            label={`Verse ${key}`}
            size="large"
          />
          <GlyphButton aria-label="The verse after" onClick={() => recitation.step(1)}>
            <ForwardGlyph className="size-icon-lg" />
          </GlyphButton>
        </HStack>
        <HStack spacing="sm" alignment="center" className="justify-around">
          <PlayerToggle label="Verses" pressed={verses} onClick={() => setVerses((v) => !v)}>
            <LyricsGlyph />
          </PlayerToggle>
          <ReciterMenu>
            {({ open: choosing, toggle }) => (
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={choosing}
                aria-label={`Reciter: ${reciter.name}. Change the recitation`}
                onClick={toggle}
                className={cn(
                  "flex h-hit min-w-0 items-center gap-xs rounded-pill px-sm hover:opacity-80",
                  focusRing,
                )}
              >
                <DockMark label={languageLabel(reciter.language)}>
                  {languageMark(reciter.language)}
                </DockMark>
                <Text as="span" font="label-sm" className="truncate">
                  {shortName(reciter)}
                </Text>
              </button>
            )}
          </ReciterMenu>
          <PlayerToggle
            label="Repeat the sura"
            pressed={recitation.repeat}
            onClick={() => recitation.setRepeat(!recitation.repeat)}
          >
            <RepeatGlyph />
          </PlayerToggle>
          <GlyphButton aria-label="Open the sura at this verse" onClick={openInReader}>
            <BookGlyph />
          </GlyphButton>
        </HStack>
      </VStack>
    </Sheet>
  );
}

/**
 * The sura's verses as lines, the one playing in the first ink and the rest in the third, as the
 * app sets them; the one playing is brought to the middle of the stage as it changes.
 */
function Verses({
  text,
  playing,
  onPlay,
}: {
  text: SuraText | null;
  playing: number;
  onPlay: (verse: number) => void;
}) {
  const list = useRef<HTMLOListElement>(null);
  const ids = useId();
  // The first verse placed is where the recitation already is: the list jumps there, and only the
  // verses after it are followed smoothly.
  const placed = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the verses arriving is a trigger too
  useEffect(() => {
    const line = list.current?.querySelector<HTMLElement>(`[data-verse="${playing}"]`);
    if (!line) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    line.scrollIntoView({
      block: "center",
      behavior: still || !placed.current ? "auto" : "smooth",
    });
    placed.current = true;
  }, [playing, text]);
  return (
    <div className="size-full overflow-y-auto">
      {/* A verse's lines a step apart, and a wider gap from one verse to the next, so the line
          recited reads as its verse's own. */}
      <ol ref={list} dir={text?.dir} aria-label="Verses" className="flex flex-col gap-lg">
        {text?.verses.map((v) => (
          <li key={v.verse} data-verse={v.verse}>
            {/* Named by its verse alone, so a screen reader moving through a long sura hears where
                it is; the lines it holds are its description, each read in its own language. */}
            <button
              type="button"
              aria-current={v.verse === playing ? "true" : undefined}
              aria-labelledby={`${ids}-${v.verse}`}
              aria-describedby={`${ids}-${v.verse}-text`}
              onClick={() => onPlay(v.verse)}
              className={cn("w-full rounded-control text-start", focusRing)}
            >
              <span id={`${ids}-${v.verse}`} className="sr-only">
                {`Verse ${v.verse}`}
              </span>
              <span id={`${ids}-${v.verse}-text`} className="block">
                <Text
                  as="span"
                  font="lead"
                  color={v.verse === playing ? "primary" : "tertiary"}
                  lang={text?.lang}
                  className="block"
                >
                  {v.text}
                </Text>
                {v.also ? (
                  <Text
                    as="span"
                    font="body"
                    color={v.verse === playing ? "primary" : "tertiary"}
                    lang={text?.alsoLang}
                    dir={text?.alsoDir}
                    className="mt-sm block"
                  >
                    {v.also}
                  </Text>
                ) : null}
                {v.arabic ? (
                  <Text
                    as="span"
                    font="arabic"
                    color={v.verse === playing ? "primary" : "tertiary"}
                    lang="ar"
                    dir="rtl"
                    className="mt-sm block"
                  >
                    {v.arabic}
                  </Text>
                ) : null}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
