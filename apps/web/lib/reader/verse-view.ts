import { TRANSLATIONS, type Verse } from "@ws/quran";

/**
 * A reading's verse as the Verse component takes it: the text, the Arabic, its transliteration, the subtitle, the
 * footnotes with ids, and the appended languages with their direction and language tag. The reader's
 * settings, where given, leave out the subtitle or the footnotes the reader has turned off.
 */
export const verseView = (
  v: Verse,
  shown: { subtitles: boolean; notes: boolean } = { subtitles: true, notes: true },
) => ({
  verseKey: v.key,
  text: v.text,
  arabic: v.arabic,
  transliteration: v.transliterated,
  subtitle: shown.subtitles ? v.subtitle : undefined,
  footnotes: shown.notes ? v.footnotes.map((text, i) => ({ id: i, text })) : [],
  alternates: v.alternates.map((a) => ({
    id: a.translation,
    text: a.text,
    dir: TRANSLATIONS[a.translation].dir,
    lang: TRANSLATIONS[a.translation].lang,
  })),
});
