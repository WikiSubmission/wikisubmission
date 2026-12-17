"use client";

import {
  FOOTNOTE_MARK,
  ROOT_VERSES_PAGE,
  type Root,
  type RootVerse,
  TRANSLATIONS,
  type Word,
} from "@ws/quran";
import { glossTerms, PageSheetProgress, Verse } from "@ws/reader";
import {
  ArabicInline,
  Button,
  Card,
  CardLink,
  CardTitle,
  GlyphLink,
  HStack,
  InfoGlyph,
  Shell,
  Table,
  TableRow,
  Text,
  VStack,
} from "@ws/ui";
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { ABOUT_VERSE } from "../../content/quran";
import { count, plural } from "../../lib/format";
import { browserQuran } from "../../lib/quran/browser";
import { type ReaderState, raise, verseHref, withStack } from "../../lib/reader/href";
import { currentStack } from "../../lib/reader/overlay";
import type { Overlay } from "../../lib/reader/params";
import { useAsync } from "../../lib/use-async";
import { type PageWord, type RootGlance, RootsProvider, VerseWords } from "../reader/verse-words";
import { StudyFailed, StudySection } from "./study-section";

type RootOverlay = Extract<Overlay, { kind: "root" }>;

/** How many forms the table shows before Show every form. */
const FORMS_SHOWN = 6;

/** The root's glosses as words to mark in a verse (`glossTerms`). Only in English, the language the glosses are written in. */
const marks = (glosses: string[]) => glosses.flatMap(glossTerms);

/** Another sheet raised over the same page: a verse's, from one of the root's verses. */
const hereWith = (overlay: Overlay) =>
  withStack(`${window.location.pathname}${window.location.search}`, raise(currentStack(), overlay));

/** Where a word stands: a verse, or the Basmalah that heads a sura unnumbered as its verse 0. */
const placeOf = ({ chapter, verse, position }: NonNullable<RootOverlay["word"]>) =>
  `${verse === 0 ? `The Basmalah of Sura ${chapter}` : `Verse ${chapter}:${verse}`}, word ${position}`;

/**
 * One of the root's verses as Verses draws a verse word by word: its key and actions, the verse word by
 * word with the words that use the root marked, and the translation beneath, its glosses marked
 * in English. The verse's words come with it, so a page of verses arrives whole.
 */
function RootVerseCard({ v, state }: { v: RootVerse; state: ReaderState }) {
  const words = useMemo<PageWord[]>(
    () => v.all.map((w) => [w.arabic, w.transliterated, w.gloss, w.root] as const),
    [v.all],
  );
  const roots = useMemo(() => {
    const out: Record<string, RootGlance> = {};
    for (const w of v.all) if (w.root && !out[w.root]) out[w.root] = { gist: w.gist };
    return out;
  }, [v.all]);
  const marked = useMemo(() => v.words.map((w) => w.position - 1), [v.words]);
  return (
    <Verse
      surface="card"
      contextHref={verseHref(state, v.chapter, v.verse)}
      verseKey={v.key}
      anchor={false}
      number={v.key}
      margin="key"
      text={v.text}
      footnoteMark={FOOTNOTE_MARK}
      wordCount={words.length}
      words={
        words.length ? (
          <RootsProvider roots={roots}>
            <VerseWords chapter={v.chapter} verse={v.verse} words={words} marked={marked} />
          </RootsProvider>
        ) : undefined
      }
      actions={
        <GlyphLink
          href={hereWith({ kind: "verse", chapter: v.chapter, verse: v.verse })}
          aria-label={ABOUT_VERSE.label(v.key)}
          title={ABOUT_VERSE.title}
        >
          <InfoGlyph />
        </GlyphLink>
      }
      highlight={state.primary === "english" ? marks(v.words.map((w) => w.gloss)) : undefined}
      showArabic={false}
    />
  );
}

/**
 * One figure of the root's overview: the number large, what it counts beneath. The number takes
 * its role's size where the card has room and shrinks to fit a narrow card (a phone's third of
 * the row), as the dashboard's figures do (`fit-tile`, `fit-numeral`).
 */
function Figure({ value, label }: { value: number | null; label: string }) {
  const shown = value === null ? "\u00a0" : value.toLocaleString("en-US");
  return (
    <Card className="fit-tile min-w-0 flex-1">
      <VStack spacing="xs" alignment="leading">
        <Text
          as="span"
          font="numeral"
          className="fit-numeral whitespace-nowrap tabular-nums"
          style={{ "--fit-chars": shown.length } as CSSProperties}
        >
          {shown}
        </Text>
        <Text as="span" font="subhead" color="secondary">
          {label}
        </Text>
      </VStack>
    </Card>
  );
}

/**
 * A root's own sheet, overview first as Apple's insights open: the root's letters large over its
 * first senses, then its figures (words, verses, forms), and the word it was opened from as a
 * card that opens that verse's sheet. Then the lexicon's senses; the forms as a table, the most
 * used first, a choice narrowing the verses; and every numbered verse that uses the root in book
 * order, each drawn as Verses draws a verse word by word, with the root's words marked. A verse's card
 * opens its sheet over the same page. Read in the browser, a page of verses at a time.
 */
export function RootStudy({ study, state }: { study: RootOverlay; state: ReaderState }) {
  const { root, word } = study;
  const [form, setForm] = useState<string | null>(null);
  const [allForms, setAllForms] = useState(false);
  const [verses, setVerses] = useState<{ items: RootVerse[]; total: number } | "failed" | null>(
    null,
  );
  // How many verses use the root in any form, kept while a form narrows the list.
  const [everyVerse, setEveryVerse] = useState<number | null>(null);
  const [more, setMore] = useState(false);
  const versesRef = useRef<HTMLDivElement>(null);

  // A failed read is forgotten by the cache; asking again under a new key reads afresh.
  const [attempt, setAttempt] = useState(0);
  const headRead = useAsync(`root:${root}:${attempt}`, () => browserQuran().root(root));
  const head: Root | null | "failed" | undefined =
    headRead.state === "done" ? headRead.value : headRead.state === "failed" ? "failed" : undefined;
  // A new root starts on all its forms.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the root is the trigger
  useEffect(() => {
    setForm(null);
    setAllForms(false);
    setEveryVerse(null);
  }, [root]);

  // The word the root was opened from, read from its verse, so a shared link shows it too.
  const fromRead = useAsync(word ? `words:${word.chapter}:${word.verse}` : null, () =>
    browserQuran().words(word?.chapter ?? 0, word?.verse),
  );
  const from: Word | null =
    fromRead.state === "done" && word
      ? (fromRead.value[0]?.words.find((w) => w.position === word.position) ?? null)
      : null;

  // Which list is on screen: the root, the form and the translation. A page of verses that
  // arrives for an earlier one (a form chosen while Show more was in flight) is dropped.
  const listing = useRef(0);
  useEffect(() => {
    const mine = ++listing.current;
    setVerses(null);
    setMore(false);
    browserQuran()
      .rootVerses(root, { form: form ?? undefined, t: state.primary })
      .then((v) => {
        if (listing.current !== mine) return;
        setVerses(v);
        if (!form) setEveryVerse(v.total);
      })
      .catch(() => listing.current === mine && setVerses("failed"));
    return () => {
      listing.current++;
    };
  }, [root, form, state.primary]);

  const loadMore = async () => {
    if (!verses || verses === "failed") return;
    const mine = listing.current;
    setMore(true);
    try {
      const next = await browserQuran().rootVerses(root, {
        form: form ?? undefined,
        t: state.primary,
        skip: verses.items.length,
      });
      if (listing.current !== mine) return;
      setVerses((now) =>
        now && now !== "failed"
          ? { items: [...now.items, ...next.items], total: next.total || now.total }
          : now,
      );
    } catch {
      // The button stays; a second press asks again.
    } finally {
      if (listing.current === mine) setMore(false);
    }
  };

  if (head === undefined) return <PageSheetProgress />;
  if (head === "failed")
    return (
      <Shell width="narrow">
        <StudyFailed what="root" onRetry={() => setAttempt((n) => n + 1)} />
      </Shell>
    );
  if (head === null)
    return (
      <Shell width="narrow">
        <Text>No word in the numbered verses has this root.</Text>
      </Shell>
    );

  const t = TRANSLATIONS[state.primary];
  const inForm = form ? head.forms.find((f) => f.form === form) : null;
  const forms = allForms ? head.forms : head.forms.slice(0, FORMS_SHOWN);
  const choose = (next: string | null) => {
    setForm(next);
    versesRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  return (
    <Shell width="narrow">
      <VStack spacing="lg" dir="ltr" className="pb-lg">
        {/* The overview: the root as the sheet's subject, its senses in a line, then its figures. */}
        <VStack spacing="md">
          <VStack spacing="xs" alignment="center" className="pt-md text-center">
            {/* Amiri draws ح and its kin well below the line, so the root keeps room beneath it. */}
            <Text as="h2" font="display" className="pb-xl">
              <ArabicInline>{root}</ArabicInline>
            </Text>
            {head.senses.length ? (
              <Text font="lead" color="secondary" width="reading">
                {head.senses.slice(0, 3).join("; ")}
              </Text>
            ) : null}
          </VStack>
          <HStack spacing="sm" alignment="stretch">
            <Figure value={head.words} label={head.words === 1 ? "word" : "words"} />
            <Figure value={everyVerse} label={everyVerse === 1 ? "verse" : "verses"} />
            <Figure value={head.forms.length} label={head.forms.length === 1 ? "form" : "forms"} />
          </HStack>
          {word ? (
            <CardLink
              href={hereWith({ kind: "verse", chapter: word.chapter, verse: word.verse })}
              className="flex items-center gap-sm"
            >
              <VStack as="span" spacing="xs" className="min-w-0 flex-1">
                <Text as="span" font="caption">
                  {placeOf(word)}
                </Text>
                {from ? (
                  <CardTitle font="body">
                    {from.transliterated}, {from.gloss}
                  </CardTitle>
                ) : null}
              </VStack>
              {from ? (
                <Text as="span" font="arabic">
                  {from.arabic}
                </Text>
              ) : null}
            </CardLink>
          ) : null}
        </VStack>

        {head.senses.length > 3 ? (
          <StudySection title="Meanings">
            <Text>{head.senses.join("; ")}</Text>
          </StudySection>
        ) : null}

        {head.forms.length > 1 ? (
          <StudySection title="Forms">
            <VStack spacing="sm" alignment="leading">
              <Table
                label="Forms"
                columns={[
                  { key: "form", header: "Form", name: true },
                  { key: "gloss", header: "Meaning", wrap: true },
                  { key: "words", header: "Words", kind: "mono", alignment: "trailing" },
                ]}
              >
                <TableRow
                  selected={form === null}
                  onSelect={() => choose(null)}
                  cells={{
                    form: "Every form",
                    gloss: "",
                    words: count(head.words),
                  }}
                />
                {forms.map((f) => (
                  <TableRow
                    key={f.form}
                    selected={form === f.form}
                    onSelect={() => choose(form === f.form ? null : f.form)}
                    cells={{
                      form: <ArabicInline>{f.spelling}</ArabicInline>,
                      gloss: f.gloss,
                      words: count(f.words),
                    }}
                  />
                ))}
              </Table>
              {head.forms.length > FORMS_SHOWN ? (
                <Button size="small" onClick={() => setAllForms((a) => !a)}>
                  {allForms ? "Show fewer forms" : `Show every form, ${head.forms.length}`}
                </Button>
              ) : null}
            </VStack>
          </StudySection>
        ) : null}

        <div ref={versesRef} className="scroll-mt-hit">
          <StudySection
            title={
              verses && verses !== "failed"
                ? `${plural(verses.total, "verse", "verses")}${inForm ? ` with ${inForm.spelling}, ${inForm.gloss}` : ""}`
                : "Verses"
            }
          >
            {verses === null ? (
              <PageSheetProgress />
            ) : verses === "failed" ? (
              <Text>These verses could not be loaded just now.</Text>
            ) : (
              <VStack dir={t.dir} lang={t.lang}>
                {verses.items.map((v) => (
                  <RootVerseCard key={v.key} v={v} state={state} />
                ))}
                {verses.items.length < verses.total ? (
                  <div>
                    <Button onClick={loadMore} disabled={more}>
                      Show {Math.min(ROOT_VERSES_PAGE, verses.total - verses.items.length)} more
                    </Button>
                  </div>
                ) : null}
              </VStack>
            )}
          </StudySection>
        </div>
      </VStack>
    </Shell>
  );
}
