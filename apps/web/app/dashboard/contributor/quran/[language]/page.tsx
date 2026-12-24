import { atLeast } from "@ws/db";
import { isTranslation } from "@ws/quran";
import { ButtonLink, Grid, Meter, Text, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { supabaseEnv } from "../../../../../lib/auth/env";
import { mayContribute } from "../../../../../lib/dashboard/contributions-server";
import { isLanguage, LANGUAGES } from "../../../../../lib/dashboard/quran-data";
import { count, plural } from "../../../../../lib/format";
import { pageMeta } from "../../../../../lib/meta/page-meta";
import { reciterPicture } from "../../../../../lib/quran/recitations";
import { requireTool } from "../../../_frame/access";
import { EditAccessProvider } from "../../../_frame/edit-access";
import { FlowRow, FlowRows } from "../../../_frame/flow";
import { chapterHref, verseHref } from "../../../developer/data/reads";
import { AddLabel, WorkLabels } from "../../library/label-controls";
import { Letters } from "../letters";
import { EXPORTS, type ExportFormat, exportHref, languageHref, SOURCE, workHref } from "../links";
import { languagePlace, languageProgress, languageShelf, suraTitles, versesBySura } from "../reads";
import { Editions } from "./editions/editions";
import { LanguageFrame, LanguagePart, ReciterRows } from "./language";
import { SuraList } from "./sura-list";

type Params = { params: Promise<{ language: string }> };

export async function generateMetadata({ params }: Params) {
  const { language } = await params;
  const l = LANGUAGES.find((x) => x.id === language);
  return pageMeta({
    kind: "page",
    title: l ? `${l.label} translation` : "Translation",
    description:
      "One language of the Quran: how far it has come and where to pick up, its PDF editions, its translators, its recitations and its text to export.",
    path: languageHref(language),
    index: false,
  });
}

const of = (held: number, whole: number) =>
  held >= whole ? `All ${count(whole)}` : `${count(held)} of ${count(whole)}`;
const at = (id: string) => id.split(":").map(Number) as [number, number];
const listed = new Intl.ListFormat("en", { style: "long", type: "conjunction" });

/** What each export holds, as its row says it. */
const EXPORT_LINES: Record<ExportFormat, string> = {
  csv: "A row a verse, for a spreadsheet",
  json: "The verses under their suras",
};

/**
 * A language's page, everything the site keeps of it in one place. For a translation, the
 * way on first (the first verse missing something after the one the viewer last wrote, so their
 * place is kept, with the first gap in the whole book beside it where that is somewhere else),
 * how many changes they made in it today and, until it is whole, how far each kind has come as a
 * meter. A whole one, as English the source is, says what it holds and has nothing to go on with.
 * Then for every language: its PDF editions (each opened, downloaded or built again, and new ones
 * made with a second language), the credits the editions are signed with (its work in the Library, edited here by
 * whoever may edit the Library), the recitations in it, its whole text to export, and its suras,
 * each with its own count, for going anywhere else. A verse's page walks on from there.
 */
export default async function LanguagePage({ params }: Params) {
  const { language } = await params;
  const { viewer } = await requireTool("quran-translations", languageHref(language));
  if (!isLanguage(language)) notFound();
  const l = LANGUAGES.find((x) => x.id === language);
  if (!l) notFound();
  const source = language === SOURCE;
  const developer = atLeast(viewer.role, "developer");
  const [place, { whole, languages }, suras, bySura, shelf, credits, recites, writable] =
    await Promise.all([
      languagePlace(language),
      languageProgress(),
      suraTitles(language),
      versesBySura(language),
      languageShelf(language),
      mayContribute("library"),
      mayContribute("quran-recitations"),
      Promise.all(
        LANGUAGES.map((x) => x.id)
          .filter(isTranslation)
          .map(async (id) => ((await mayContribute("quran-translations", id)) ? [id] : [])),
      ),
    ]);
  // An edition is the Library's file and each of its languages' words, as the database asks.
  const writes = writable.flat().some((id) => id === language);
  const beside = writable.flat().filter((id) => id !== language);
  const p = languages.find((x) => x.language === language);
  const href = (id: string) => {
    const [c, v] = at(id);
    return workHref(language, c, v);
  };
  // The way on, while there is anything left to write.
  const onward = place.resume
    ? { id: place.resume, label: `Continue at ${place.resume}` }
    : place.missing
      ? { id: place.missing, label: `Write ${place.missing}` }
      : null;
  // The first gap in the whole book, where their own place is further on.
  const earlier = place.missing && place.missing !== onward?.id ? place.missing : null;
  const kinds = [
    { name: "Verses", held: p?.verses ?? 0, whole: whole.verses },
    { name: "Subtitles", held: p?.subtitles ?? 0, whole: whole.subtitles },
    { name: "Footnotes", held: p?.footnotes ?? 0, whole: whole.footnotes },
    { name: "Sura titles", held: p?.titles ?? 0, whole: whole.titles },
  ];
  // English's suras open in Data, a developer's; a contributor reads English and writes none of it.
  const suraHref = (chapter: number) =>
    source ? chapterHref(chapter) : workHref(language, chapter, 1);
  const showSuras = !source || developer;
  const today = place.today
    ? ` You made ${plural(place.today, "change", "changes")} to it today.`
    : "";
  const complete = kinds.every((k) => k.held >= k.whole);
  const holds = kinds.map((k) => `${count(k.whole)} ${k.name.toLowerCase()}`);
  const said = source
    ? `The language every other is translated from: ${listed.format(holds)}.`
    : complete
      ? `Complete, with ${listed.format(holds)}.${today}`
      : `${of(p?.verses ?? 0, whole.verses)} verses are written.${today}`;
  return (
    <LanguageFrame
      title={l.native === l.label ? l.label : `${l.label}, ${l.native}`}
      said={said}
      acts={
        !source && onward ? (
          <>
            <ButtonLink variant="primary" href={href(onward.id)}>
              {onward.label}
            </ButtonLink>
            {earlier ? <ButtonLink href={href(earlier)}>First gap, {earlier}</ButtonLink> : null}
          </>
        ) : null
      }
    >
      {source || complete ? null : (
        <LanguagePart title="Progress">
          <Grid cols={4} base={2} spacing="md">
            {kinds.map((k) => (
              <VStack key={k.name} spacing="xs">
                <Text font="label">{k.name}</Text>
                <Meter label={k.name} value={k.held} max={k.whole} surface="page" />
                <Text font="caption">{of(k.held, k.whole)}</Text>
              </VStack>
            ))}
          </Grid>
        </LanguagePart>
      )}
      <ReciterRows
        language={language}
        reciters={shelf.reciters.map(({ picture_path, ...r }) => ({
          ...r,
          src: reciterPicture(supabaseEnv().url, { picture_path }),
        }))}
        mayAdd={recites}
      />
      {isTranslation(language) ? (
        <Editions
          language={language}
          editions={shelf.editions}
          beside={beside}
          mayBuild={credits && writes}
        />
      ) : null}
      {shelf.work ? (
        <EditAccessProvider editable={credits}>
          <LanguagePart
            title="Credits"
            add={
              shelf.work.authors.length ? (
                <AddLabel
                  kind="author"
                  work={shelf.work.id}
                  taken={shelf.work.authors.map((a) => a.id)}
                  glyph
                />
              ) : undefined
            }
          >
            <WorkLabels kind="author" work={shelf.work.id} labels={shelf.work.authors} />
          </LanguagePart>
        </EditAccessProvider>
      ) : null}
      <LanguagePart title="Export">
        <FlowRows>
          {(Object.keys(EXPORTS) as ExportFormat[]).map((format) => (
            <FlowRow
              key={format}
              href={exportHref(language, format)}
              file="save"
              picture={<Letters>{EXPORTS[format].label}</Letters>}
              title={`${l.label} as ${EXPORTS[format].label}`}
              note={EXPORT_LINES[format]}
            />
          ))}
        </FlowRows>
      </LanguagePart>
      {showSuras ? (
        <LanguagePart title="Suras">
          <SuraList
            direction={l.dir}
            lang={l.lang}
            verseHref={source ? verseHref(1, 1) : workHref(language, 1, 1)}
            suras={suras.map((s) => ({
              number: s.number,
              title: s.title,
              english: s.english,
              verses: s.verses,
              held: Math.min(bySura[s.number] ?? 0, s.verses),
              href: suraHref(s.number),
            }))}
          />
        </LanguagePart>
      ) : null}
    </LanguageFrame>
  );
}
