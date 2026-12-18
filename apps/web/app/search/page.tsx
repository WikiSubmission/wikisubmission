import { libraryFound } from "@ws/db";
import {
  chaptersNamed,
  hasVerse,
  isRange,
  parseChapter,
  parseVerseKey,
  parseVerseRefs,
  TRANSLATIONS,
} from "@ws/quran";
import { ChipLink, Page, PageHeader, SearchGlyph, Shell, Text, VStack } from "@ws/ui";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { drawSubjects, SubjectGrid } from "../../components/book-shelves";
import { Invitation } from "../../components/reader/invitation";
import { FiltersSlot } from "../../components/result-filters";
import { BeforeSearch } from "../../components/search-before";
import { StagedSearch } from "../../components/search-hits";
import { SearchResults } from "../../components/search-results";
import { EVERYTHING_DESCRIPTION, sectionPlace } from "../../content/search";
import { aiConfigured } from "../../lib/ai";
import { publicLibrary } from "../../lib/library";
import { pageMeta } from "../../lib/meta/page-meta";
import { getChapters, searchQuran, translationFrom } from "../../lib/quran";
import { getTopicsOrNone } from "../../lib/quran/topics";
import { plainState, searchHref, suraHref, verseHref } from "../../lib/reader/href";
import { quranQuery, type RawQuery, rowsFrom, settingsFrom } from "../../lib/reader/params";
import { EVERYTHING, scopedSearchHref, scopeIn } from "../../lib/search/scopes";
import { siteScopes } from "../../lib/search/scopes-server";
import { siteExamples } from "../../lib/search/targets";
import { topicsNamed } from "../../lib/search/topics-named";
import { wordTally } from "../../lib/search/word-tally";
import { QueryTitle } from "./query-title";
import { RestSearch } from "./rest-search";

/** The tab names the query, as the reader's results page does. */
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<RawQuery>;
}): Promise<Metadata> {
  const q = (quranQuery(await searchParams).q ?? "").trim();
  return pageMeta({
    kind: "page",
    title: q ? `Search: ${q}` : "Search",
    description: EVERYTHING_DESCRIPTION,
    path: "/search",
    index: false,
  });
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** Past this many letters a query is a sentence, and heads the page at heading size. */
const LONG_QUERY = 32;

/**
 * The site's results page: Everything, or one body of material (`in=`), ranked by relevance with
 * the overview above. A search in the Quran also has every match of the words, set by set, as the
 * reader's results page has them, so a reader who narrows to the Quran stays here. A verse key or
 * a sura number opens the reader there; the addresses come from the reader's builders, so every
 * setting a link carried comes along. Without an AI service nothing can rank the library, so every
 * search is the reader's. The page opens as the site's other pages do, its title band holding
 * the query (a press away from being changed) and where it was searched, when narrowed.
 */
export default async function Search({ searchParams }: { searchParams: Promise<RawQuery> }) {
  const params = await searchParams;
  // Through the same reading every Quran page uses, so a repeated parameter is one value.
  const raw = quranQuery(params);
  const settings = settingsFrom(raw);
  const searchState = { ...plainState, ...settings };
  const query = (raw.q ?? "").trim();
  const scopes = await siteScopes();
  const chosenScope = scopeIn(scopes, one(params.in));
  const scope = chosenScope.id;

  // A range or a list of references is a set of passages, which the reader's results page reads
  // out ("2:255-260", "2:3, 8:4-5"), as the reader's own search does. One verse opens in its sura.
  const refs = parseVerseRefs(query);
  if (refs && (refs.length > 1 || refs.some(isRange))) redirect(searchHref(settings, query));
  const key = parseVerseKey(query);
  if (key) {
    const verse = isRange(key) ? key.from : key.verse;
    // A key past the sura's end, "9:128", still names the sura: it opens at the top.
    redirect(
      hasVerse(key.chapter, verse)
        ? verseHref(settings, key.chapter, verse)
        : suraHref(settings, key.chapter),
    );
  }
  const chapter = parseChapter(query);
  if (chapter) redirect(suraHref(settings, chapter));
  if (!aiConfigured) redirect(searchHref(settings, query));

  // In the Quran, the closest matches lead and every match of the words follows, in the reader's
  // translation, as the reader's own results page has them.
  const translation = translationFrom(raw.t);
  const result =
    query && scope === "scripture" ? await searchQuran(query, translation, rowsFrom(raw)) : null;
  // The suras the query names by title lead, under Everything and in the Quran: a reader who types
  // a sura's name most likely means the sura.
  const suras = (
    result
      ? result.chapters
      : query && scope === EVERYTHING
        ? chaptersNamed(await getChapters("english"), query)
        : []
  ).map((c) => ({
    number: c.number,
    title: c.title,
    transliterated: c.transliterated,
    verses: c.verses,
  }));

  // The topics, themes and figures the query names, a few, under Everything: the way to a subject's
  // page, as a sura's name is to the sura.
  const topics = query && scope === EVERYTHING ? topicsNamed(await getTopicsOrNone(), query) : [];

  // The works the query names by title or credit, under a Library scope or everything: the
  // index reads a work's text, and a work with none to read, a Quran edition, is found by name.
  let libraryUnavailable = false;
  const works =
    query && scope !== "scripture"
      ? (
          await libraryFound(publicLibrary(), {
            query,
            limit: 6,
            section: scope === EVERYTHING ? undefined : scope,
          }).catch(() => {
            libraryUnavailable = true;
            return { rows: [] };
          })
        ).rows
      : [];

  if (query)
    return (
      <Page
        backdrop="meridians"
        // At least the screen's height, so the footer stays below while the search runs.
        className="min-h-svh pb-section-lg"
        header={
          <VStack spacing="md">
            <PageHeader
              size={query.length > LONG_QUERY ? "small" : "regular"}
              title={
                <>
                  <QueryTitle query={query} />
                  {scope === EVERYTHING ? null : (
                    <>
                      {" "}
                      <Text
                        as="span"
                        font={query.length > LONG_QUERY ? "heading" : "hero"}
                        color="secondary"
                      >
                        {sectionPlace(chosenScope)}
                      </Text>
                    </>
                  )}
                </>
              }
            />
            {/* The sets of results to choose among, once the search is in (`StagedSearch`). */}
            <FiltersSlot />
          </VStack>
        }
      >
        {libraryUnavailable ? (
          <Text color="secondary">Library titles could not be loaded. Reload to try again.</Text>
        ) : null}
        {/* The dock rests on the search. */}
        <RestSearch query={query} scope={scope} />
        {/* Keyed by the search, so what was asked for the last one never lands on this one. */}
        <StagedSearch
          key={`${scope}:${query}`}
          query={query}
          scope={scope}
          state={searchState}
          surface="page"
          suras={suras}
          works={works}
          topics={topics}
          {...(result
            ? {
                count: 10,
                title: "Closest matches",
                own: wordTally(result),
              }
            : {})}
        >
          {result ? (
            <SearchResults
              surasAbove
              rows={rowsFrom(raw)}
              result={result}
              state={searchState}
              dir={TRANSLATIONS[translation].dir}
              lang={TRANSLATIONS[translation].lang}
              onSite
            />
          ) : null}
        </StagedSearch>
      </Page>
    );

  return (
    // Nothing searched yet: the page opens as the chat does, the invitation and a few queries to
    // try centered in the page, then the way to ask and what was read and searched lately, with
    // the dock below as the field, which waits as its prompt.
    <main id="content" className="flex min-h-svh flex-1 flex-col justify-center pb-section-lg">
      <RestSearch query={query} scope={scope} />
      <Shell width="narrow">
        <Text as="h1" font="title" className="sr-only">
          Search
        </Text>
        <VStack spacing="xl">
          <Invitation
            glyph={<SearchGlyph className="glyph-text" />}
            title="Find anything."
            tries={siteExamples(scope).map((ex) => (
              <ChipLink key={ex} href={scopedSearchHref(ex, scope)}>
                {ex}
              </ChipLink>
            ))}
          />
          {/* The way to ask, the latest chats and history's latest, as the app's search opens. */}
          <BeforeSearch scope={scope} />
          {/* What the book teaches by subject, one grid under Explore, as the app's search has it. */}
          {scope === EVERYTHING ? (
            <SubjectGrid subjects={drawSubjects(await getTopicsOrNone())} />
          ) : null}
        </VStack>
      </Shell>
    </main>
  );
}
