import { atLeast } from "@ws/db";
import { editionLabel, isTranslation } from "@ws/quran";
import {
  ButtonLink,
  DownloadGlyph,
  Fact,
  Facts,
  GlyphLink,
  Grid,
  HStack,
  Meter,
  Pill,
  Table,
  TableRow,
  Text,
  VStack,
} from "@ws/ui";
import { notFound } from "next/navigation";
import { mayContribute } from "../../../../../lib/dashboard/contributions-server";
import { isLanguage, LANGUAGES } from "../../../../../lib/dashboard/quran-data";
import { count, plural } from "../../../../../lib/format";
import { pageMeta } from "../../../../../lib/meta/page-meta";
import { bookHref } from "../../../../../lib/reader/edition";
import { requireTool } from "../../../_frame/access";
import { EditAccessProvider } from "../../../_frame/edit-access";
import { SheetTitle } from "../../../_frame/sheet-frame";
import { Group } from "../../../_frame/tab-page";
import { chapterHref, dataHref, verseHref } from "../../../developer/data/reads";
import { AddLabel, WorkLabels } from "../../library/label-controls";
import {
  EXPORTS,
  type ExportFormat,
  exportHref,
  languageHref,
  recitationHref,
  workHref,
} from "../links";
import { languagePlace, languageProgress, languageShelf, suraTitles, versesBySura } from "../reads";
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

/** The language every other is translated from, whose words are a developer's to correct. */
const SOURCE = "english";

const of = (held: number, whole: number) =>
  held >= whole ? `All ${count(whole)}` : `${count(held)} of ${count(whole)}`;
const at = (id: string) => id.split(":").map(Number) as [number, number];
const megabytes = (bytes: number) =>
  `${(bytes / 1048576).toLocaleString("en-US", { maximumFractionDigits: 1 })} MB`;

/** What each export holds, as its row says it. */
const EXPORT_LINES: Record<ExportFormat, string> = {
  csv: "A row a verse, for a spreadsheet",
  json: "The verses under their suras",
};

/**
 * A language in the sheet, everything the site keeps of it in one place. For a translation, the
 * way on first (the first verse missing something after the one the viewer last wrote, so their
 * place is kept, with the first gap in the whole book beside it where that is somewhere else),
 * how many changes they made in it today and how far each kind has come as a meter. English, the
 * source, is whole by definition: its counts stand as facts, and a developer corrects it in Data.
 * Then for every language: its PDF editions as kept (alone and with the Arabic, each opened or
 * downloaded), the credits the editions are signed with (its work in the Library, edited here by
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
  const [place, { whole, languages }, suras, bySura, shelf, credits] = await Promise.all([
    languagePlace(language),
    languageProgress(),
    suraTitles(language),
    versesBySura(language),
    languageShelf(language),
    mayContribute("library"),
  ]);
  const p = languages.find((x) => x.language === language);
  const href = (id: string) => {
    const [c, v] = at(id);
    return workHref(language, c, v);
  };
  const onward = place.resume
    ? { id: place.resume, label: `Continue at ${place.resume}` }
    : place.missing
      ? { id: place.missing, label: `Write ${place.missing}` }
      : { id: "1:1", label: "Read from 1:1" };
  // The first gap in the whole book, where their own place is further on.
  const earlier = place.missing && place.missing !== onward.id ? place.missing : null;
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
  return (
    <>
      <SheetTitle title={l.label} caption={l.native === l.label ? undefined : l.native} />
      <VStack spacing="lg">
        {source ? (
          developer ? (
            <HStack spacing="sm" wrap>
              <ButtonLink variant="primary" href={dataHref()}>
                Correct in Data
              </ButtonLink>
            </HStack>
          ) : null
        ) : (
          <HStack spacing="sm" wrap>
            <ButtonLink variant="primary" href={href(onward.id)}>
              {onward.label}
            </ButtonLink>
            {earlier ? <ButtonLink href={href(earlier)}>First gap, {earlier}</ButtonLink> : null}
          </HStack>
        )}
        {!source && place.today ? (
          <Facts label="Today">
            <Fact name="Your changes today">{plural(place.today, "change", "changes")}</Fact>
          </Facts>
        ) : null}
        {source ? (
          <Group id="contents" title="Contents">
            <Facts label="Contents">
              {kinds.map((k) => (
                <Fact key={k.name} name={k.name}>
                  {count(k.whole)}
                </Fact>
              ))}
            </Facts>
          </Group>
        ) : (
          <Group id="progress" title="Progress">
            <Grid cols={4} base={2} spacing="md">
              {kinds.map((k) => (
                <VStack key={k.name} spacing="xs">
                  <Text font="label">{k.name}</Text>
                  <Meter label={k.name} value={k.held} max={k.whole} surface="page" />
                  <Text font="caption">{of(k.held, k.whole)}</Text>
                </VStack>
              ))}
            </Grid>
          </Group>
        )}
        <Group id="editions" title="Editions">
          <Facts label="Editions">
            {shelf.editions.map((e) => {
              const edition = isTranslation(language) ? { language, arabic: e.arabic } : null;
              const label = edition
                ? editionLabel(edition)
                : `${l.label}${e.arabic ? " with Arabic" : ""}`;
              if (!edition || !e.kept)
                return (
                  <Fact key={e.key} name={label}>
                    Not built yet
                  </Fact>
                );
              const file = bookHref(edition);
              return (
                <Fact
                  key={e.key}
                  name={label}
                  as="a"
                  href={file}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Open ${label}`}
                  accessory={
                    <GlyphLink
                      as="a"
                      href={`${file}?download`}
                      aria-label={`Download ${label}`}
                      className="ms-xs"
                    >
                      <DownloadGlyph />
                    </GlyphLink>
                  }
                >
                  {`PDF, ${megabytes(e.kept.size_bytes)}, edition ${e.kept.built_from.slice(0, 8)}`}
                </Fact>
              );
            })}
          </Facts>
        </Group>
        {shelf.work ? (
          <EditAccessProvider editable={credits}>
            <Group
              id="credits"
              title="Credits"
              action={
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
            </Group>
          </EditAccessProvider>
        ) : null}
        {shelf.reciters.length ? (
          <Group id="recitations" title="Recitations">
            <Table label="Recitations" head={false} columns={[{ key: "name", header: "Reciter" }]}>
              {shelf.reciters.map((r) => (
                <TableRow
                  key={r.id}
                  href={recitationHref(r.id)}
                  cells={{
                    name: (
                      <HStack as="span" spacing="xs" wrap>
                        <span>{r.name}</span>
                        {r.in_progress ? (
                          <Pill size="small">
                            {r.published ? "Live, in progress" : "In progress"}
                          </Pill>
                        ) : r.published ? null : (
                          <Pill size="small">Not live</Pill>
                        )}
                      </HStack>
                    ),
                  }}
                />
              ))}
            </Table>
          </Group>
        ) : null}
        <Group id="export" title="Export">
          <Facts label="Export">
            {(Object.keys(EXPORTS) as ExportFormat[]).map((format) => (
              <Fact
                key={format}
                name={EXPORTS[format].label}
                as="a"
                href={exportHref(language, format)}
                download
                aria-label={`Download ${l.label} as ${EXPORTS[format].label}`}
              >
                {EXPORT_LINES[format]}
              </Fact>
            ))}
          </Facts>
        </Group>
        {showSuras ? (
          <Group id="suras" title="Suras">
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
          </Group>
        ) : null}
      </VStack>
    </>
  );
}
