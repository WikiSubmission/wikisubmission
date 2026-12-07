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
  Menu,
  Meter,
  Option,
  OptionHeading,
  OptionList,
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
import { Fragment, useEffect, useRef, useState } from "react";
import { byLanguage, languageLabel, languageMark, shortName } from "../../lib/quran/recitations";
import { readerStateFrom, verseHref, withSettings } from "../../lib/reader/href";
import { useAddressSearch } from "../../lib/reader/overlay";
import { quranQuery } from "../../lib/reader/params";
import { useNoteVerse } from "../history/history";
import { useRecitation } from "./recitation";

/**
 * A sura's verses as the player shows them: in the reader's translation, with the Arabic beneath
 * each where the reader has it on or the reciter recites it, and the translation a reciter recites
 * in beneath each where it is not the reader's own (`also`).
 */
interface SuraText {
  title: string;
  dir: "ltr" | "rtl";
  alsoDir?: "ltr" | "rtl";
  alsoLang?: string;
  verses: Array<{ verse: number; text: string; arabic?: string; also?: string }>;
}

/** The suras' texts this tab has read, by sura and languages, so a sura read again shows at once. */
const read = new Map<string, Promise<SuraText | null>>();

function suraText(
  chapter: number,
  primary: string,
  arabic: boolean,
  also: string | undefined,
): Promise<SuraText | null> {
  const key = `${chapter}:${primary}:${arabic}:${also ?? ""}`;
  let held = read.get(key);
  if (!held) {
    held = fetch(
      `/api/sura?chapter=${chapter}&t=${primary}${arabic ? "&arabic=1" : ""}${also ? `&also=${also}` : ""}`,
    )
      .then((r) => (r.ok ? (r.json() as Promise<SuraText>) : null))
      .catch(() => null);
    // A failure is not kept, so the next opening asks again.
    void held.then((t) => {
      if (!t) read.delete(key);
    });
    read.set(key, held);
  }
  return held;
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
  const [choosing, setChoosing] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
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

  // A voice chosen in a language the reader does not show turns it on in the reader's settings, as
  // the app does: a Persian reciter brings the Persian in beneath the verses, an Arabic one the
  // Arabic. Only on the reader's own pages, whose address holds its settings.
  const chooseReciter = (id: string, language: string) => {
    recitation?.choose(id);
    if (!window.location.pathname.startsWith("/quran")) return;
    const next =
      language === "arabic"
        ? languages.arabic
          ? null
          : { ...languages, arabic: true }
        : isTranslation(language) && language !== primary && !languages.also.includes(language)
          ? { ...languages, also: [...languages.also, language] }
          : null;
    if (next)
      router.replace(withSettings(`${window.location.pathname}${window.location.search}`, next), {
        scroll: false,
      });
  };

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
          {/* The button takes no ref; the menu hangs from the span around it. */}
          <span ref={anchor} className="inline-flex min-w-0">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={choosing}
              aria-label={`Reciter: ${reciter.name}. Change the recitation`}
              onClick={() => setChoosing((c) => !c)}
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
          </span>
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
      <Menu
        anchor={anchor}
        open={choosing}
        onClose={() => setChoosing(false)}
        aria-label="Recitations"
      >
        <OptionList role="group" aria-label="Recitations">
          {/* Each language once, in the order it first comes, its voices beneath in theirs, as
              the app's menu gathers them (`ReciterChoices`). */}
          {byLanguage(recitation.reciters).map(([language, voices]) => (
            <Fragment key={language}>
              <OptionHeading>{languageLabel(language)}</OptionHeading>
              {voices.map((r) => (
                <Option
                  key={r.id}
                  title={shortName(r)}
                  subtitle={
                    r.in_progress ? "In progress" : shortName(r) === r.name ? undefined : r.name
                  }
                  selected={r.id === reciter.id}
                  onClick={() => {
                    chooseReciter(r.id, r.language);
                    setChoosing(false);
                  }}
                />
              ))}
            </Fragment>
          ))}
        </OptionList>
      </Menu>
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
            <button
              type="button"
              aria-current={v.verse === playing ? "true" : undefined}
              onClick={() => onPlay(v.verse)}
              className={cn("w-full rounded-control text-start", focusRing)}
            >
              <Text
                as="span"
                font="lead"
                color={v.verse === playing ? "primary" : "tertiary"}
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
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
