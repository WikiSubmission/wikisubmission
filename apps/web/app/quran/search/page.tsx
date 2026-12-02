import {
  formatRef,
  inSura,
  isRange,
  parseChapter,
  parseVerseKey,
  parseVerseRefs,
  TRANSLATIONS,
} from "@ws/quran";
import {
  CardLink,
  CardTitle,
  ChevronGlyph,
  ChipLink,
  SearchGlyph,
  Shell,
  SparkleGlyph,
  Text,
  VStack,
} from "@ws/ui";
import type { Metadata } from "next";
import { AiOverview } from "../../../components/ai-overview";
import { KeepSearch } from "../../../components/history/keep-search";
import { Invitation } from "../../../components/reader/invitation";
import { Passages } from "../../../components/reader/passages";
import { ResultsMenu } from "../../../components/reader/results-menu";
import { StagedSearch } from "../../../components/search-hits";
import { SearchResults } from "../../../components/search-results";
import { ASK_ACTION, MESSAGE_PROMPT } from "../../../content/assistant";
import { EXAMPLES, SEARCH_DESCRIPTION, SEARCH_SCOPE } from "../../../content/search";
import { aiConfigured } from "../../../lib/ai";
import { pageMeta } from "../../../lib/meta/page-meta";
import {
  alsoFrom,
  getChapters,
  getPassages,
  getReading,
  searchQuran,
  translationFrom,
} from "../../../lib/quran";
import {
  chatHref,
  type Place,
  plainState,
  readerStateFrom,
  searchHref,
} from "../../../lib/reader/href";
import { quranQuery, type RawQuery, rowsFrom } from "../../../lib/reader/params";
import { wordTally } from "../../../lib/search/word-tally";
import { QuranFrame } from "../_shell/frame";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<RawQuery>;
}): Promise<Metadata> {
  const { q } = quranQuery(await searchParams);
  return pageMeta({
    kind: "page",
    title: q ? `Search: ${q}` : "Search",
    description: SEARCH_DESCRIPTION,
    path: searchHref(plainState, ""),
    index: false,
  });
}

/** The results page: the matches in the reading column, and the dock holding the query and its count. */
export default async function Search({ searchParams }: { searchParams: Promise<RawQuery> }) {
  const query = quranQuery(await searchParams);
  const q = query.q?.trim() ?? "";
  const translation = translationFrom(query.t);
  const also = alsoFrom(query.also, translation);
  const scope = query.c ?? null;
  // References, "2:3, 8:4-5" or one verse that exists, "97 5", are a set of passages and nothing
  // else: the words of a reference only match other verses' numbers. A key past its sura's end,
  // "9:130", still names the sura, which leads the matches; "16" is Sura 16 first.
  const refs = parseVerseRefs(q);
  const passages =
    refs && (refs.length > 1 || refs.some((r) => isRange(r) || inSura(r))) ? refs : null;
  const typed = passages ? null : parseVerseKey(q);
  // Past its sura's end the key reads as the sura alone, which then leads as "16" does.
  const past = typed && !inSura(typed) ? typed.chapter : null;
  const key = past ? null : typed;
  const suraN = key || passages ? null : (past ?? parseChapter(q));
  // Each passage, and a searched key, is also read on its own (getPassages).
  const parts = passages ?? (key ? [key] : []);
  const [result, chapters, direct, read] = await Promise.all([
    q && !passages ? searchQuran(q, translation, scope ?? undefined, rowsFrom(query)) : null,
    getChapters(translation),
    key ? getReading(key.chapter, translation, also) : null,
    parts.length ? getPassages(parts, translation, also) : null,
  ]);
  const keyNotes = key ? read?.notes.get(formatRef(key)) : undefined;
  const directVerses = key
    ? (direct?.verses ?? []).filter((v) =>
        isRange(key) ? v.verse >= key.from && v.verse <= key.to : v.verse === key.verse,
      )
    : [];
  const directChapter = suraN ? (chapters.find((c) => c.number === suraN) ?? null) : null;
  const state = readerStateFrom(query, {
    kind: "search",
    query: q,
    ...(scope ? { scope } : {}),
  });
  const total = passages
    ? passages.length
    : directVerses.length +
      (directChapter ? 1 : 0) +
      (result?.chapters.length ?? 0) +
      (result?.verses.total ?? 0) +
      (result?.subtitles.total ?? 0) +
      (result?.footnotes.total ?? 0) +
      (result?.documents.total ?? 0);
  // A word search in the whole book is done in stages, with the suras it names leading.
  const staged = Boolean(aiConfigured && result && !key && !suraN && !scope);
  const place: Place = passages
    ? {
        kind: "passages",
        label: passages.length === 1 && passages[0] ? formatRef(passages[0]) : "Passages",
        count: passages.length,
      }
    : {
        kind: "search",
        query: q,
        // The closest matches are found in the sheet, so a staged search's count is not known here.
        ...(staged ? {} : { total }),
        ...(scope ? { scope } : {}),
      };

  // Every match of the words, as the database ranks the whole book.
  const words = result ? (
    <SearchResults
      surasAbove={staged}
      rows={rowsFrom(query)}
      result={result}
      state={state}
      dir={TRANSLATIONS[translation].dir}
      lang={TRANSLATIONS[translation].lang}
      direct={{
        verses: directVerses.map((v) => ({
          key: v.key,
          verse: v.verse,
          text: v.text,
          arabic: v.arabic,
          subtitle: v.subtitle,
          footnotes: keyNotes?.get(v.key) ?? v.footnotes,
        })),
        chapter: directChapter
          ? {
              number: directChapter.number,
              title: directChapter.title,
              transliterated: directChapter.transliterated,
              verses: directChapter.verses,
            }
          : null,
      }}
    />
  ) : null;

  return (
    <QuranFrame state={state} place={place}>
      {/* The verses read in the reader's languages and are chosen together from the sheet's menu. */}
      <ResultsMenu
        state={state}
        place={place}
        verses={
          Boolean(passages) || directVerses.length > 0 || (result?.verses.total ?? 0) > 0 || staged
        }
      />
      {/* Kept in the reader's history as the Quran's search, with the result opened from it. */}
      {q && !passages ? <KeepSearch query={q} scope="scripture" /> : null}
      <div dir="ltr">
        <Shell width="narrow">
          {/* A query and a set of passages are named by the sheet's bar; only the empty page names itself. */}
          {q ? (
            <Text as="h1" font="title" className="sr-only">
              {passages ? "Passages" : `Search: ${q}`}
            </Text>
          ) : (
            /* Nothing searched yet: the page opens as the chat does, an invitation over a few
               queries to try, the dock below it the field, and what the search covers as the
               field's note at the foot. */
            <VStack spacing="lg" data-sheet-fill>
              <Text as="h1" font="title" className="sr-only">
                Search
              </Text>
              <Invitation
                glyph={<SearchGlyph className="glyph-text" />}
                title="Find anything."
                tries={EXAMPLES.map((ex) => (
                  <ChipLink key={ex} href={searchHref(state, ex)}>
                    {ex}
                  </ChipLink>
                ))}
              >
                {/* A question rather than a search goes to the chat: one card, the door to it,
                    when the site has an AI service to answer. */}
                {aiConfigured ? (
                  <VStack width="status" className="w-full self-center pt-sm">
                    <CardLink href={chatHref(state)} className="flex items-center gap-md">
                      <span className="flex size-hit shrink-0 items-center justify-center rounded-pill bg-accent-wash">
                        <SparkleGlyph color="accent" aria-hidden />
                      </span>
                      <VStack as="span" spacing="xs" className="min-w-0 flex-1">
                        <CardTitle>{ASK_ACTION}</CardTitle>
                        <Text as="span" font="caption">
                          {MESSAGE_PROMPT}: a verse, a sura, or what the Quran says about anything.
                        </Text>
                      </VStack>
                      <ChevronGlyph color="tertiary" aria-hidden />
                    </CardLink>
                  </VStack>
                ) : null}
              </Invitation>
              <Text font="caption" className="-mb-sm mt-auto text-center">
                {SEARCH_SCOPE}
              </Text>
            </VStack>
          )}
          {passages && read ? (
            <Passages
              refs={passages}
              readings={read.readings}
              notes={read.notes}
              state={state}
              dir={TRANSLATIONS[translation].dir}
              lang={TRANSLATIONS[translation].lang}
            />
          ) : null}
          {/* Every set stays mounted while a reader moves between them with the filters. */}
          {staged ? (
            <StagedSearch
              key={q}
              query={q}
              scope="scripture"
              state={state}
              surface="sheet"
              count={10}
              title="Closest matches"
              suras={result?.chapters ?? []}
              own={result ? wordTally(result) : []}
            >
              {words}
            </StagedSearch>
          ) : (
            <>
              {aiConfigured && result && !key && !suraN ? (
                <AiOverview key={q} query={q} scope="scripture" state={state} />
              ) : null}
              {words}
            </>
          )}
        </Shell>
      </div>
    </QuranFrame>
  );
}
