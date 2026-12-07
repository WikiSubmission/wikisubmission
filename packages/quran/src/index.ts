/**
 * The Quran domain: typed reads over the database and the small amount of logic the reader
 * needs (verse keys, ranges, translation columns, footnote marks). No UI, no env, no cache.
 * Apps supply a client and add caching at their edge.
 *
 * This list is the package's surface. A helper the modules share stays out of it until an app
 * needs it; the tests import modules directly.
 */

export {
  type AccountKind,
  type Chapter,
  type ChapterReading,
  chaptersNamed,
  createQuran,
  MAX_SEARCH_ROWS,
  MAX_SEARCH_WORDS,
  QURAN_SHAPE,
  type Quran,
  ROOT_VERSES_PAGE,
  type SearchHit,
  type SearchResult,
  type Suggestion,
  type Verse,
} from "./client.ts";
export {
  type Block,
  blocksText,
  contextSpan,
  excerpt,
  type ListItem,
  type Run,
} from "./documents.ts";
export { type Edition, editionKey, editionLabel, editionOf } from "./editions.ts";
export {
  APPENDIX_COUNT,
  CHAPTER_COUNT,
  FOOTNOTE_MARK,
  formatRef,
  hasVerse,
  inSura,
  isRange,
  parseAppendix,
  parseChapter,
  parseVerseKey,
  parseVerseRefs,
  quoteVerse,
  type VerseKey,
  type VerseRange,
  verseCount,
} from "./keys.ts";
export { noteReferences } from "./notes.ts";
export {
  DEFAULT_TRANSLATION,
  isTranslation,
  TRANSLATIONS,
  type Translation,
} from "./translations.ts";
export {
  type Root,
  type RootVerse,
  rootFromSlug,
  rootSlug,
  type VerseWords,
  type Word,
} from "./words.ts";
