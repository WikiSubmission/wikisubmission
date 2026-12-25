import { DEFAULT_TRANSLATION, isTranslation, TRANSLATIONS } from "@ws/quran";
import { site } from "@ws/site";
import { absolute } from "@ws/site/meta";
import {
  Band,
  Bands,
  ButtonLink,
  CheckSeal,
  ChevronGlyph,
  ChipLink,
  DownloadGlyph,
  Fact,
  Facts,
  HStack,
  Lede,
  Page,
  Pagination,
  Rail,
  Text,
  TextLink,
  VStack,
} from "@ws/ui";
import { notFound, permanentRedirect } from "next/navigation";
import type { ReactNode } from "react";
import { CopyText } from "../../../../components/copy-text";
import { PeopleNames } from "../../../../components/people";
import { SharePage } from "../../../../components/share-page";
import { StudioMarks, unsaidLanguage } from "../../../../components/studio/studio-marks";
import { TermsMark } from "../../../../components/studio/terms-mark";
import { supabaseEnv } from "../../../../lib/auth/env";
import { plural } from "../../../../lib/format";
import { JsonLd } from "../../../../lib/meta/json-ld";
import { DESCRIPTION, type PageMeta, pageMeta } from "../../../../lib/meta/page-meta";
import type { Playable } from "../../../../lib/music";
import { getReading, getReciters } from "../../../../lib/quran";
import { recitationUrl, verseFile } from "../../../../lib/quran/recitations";
import {
  albumHref,
  archiveFields,
  creditLine,
  fields,
  fileHref,
  isAudio,
  isShelf,
  isWide,
  origins,
  rawHref,
  type StudioFile,
  saveHref,
  shelfHref,
  shelves,
  sizeOf,
  termsOf,
  typeOf,
  verseRawHref,
  versesSaveHref,
} from "../../../../lib/studio";
import {
  studioAlbum,
  studioAlike,
  studioFile,
  studioRecitation,
} from "../../../../lib/studio/catalog";
import { managesFile } from "../../../../lib/studio/manages";
import { cardMark, previewHref, previewSize } from "../../../../lib/studio/preview";
import { filePage } from "../../../dashboard/contributor/studio/links";
import { DownloadMenu } from "../../studio-downloads";
import { StudioRoll } from "../../studio-roll";
import { StudioSection } from "../../studio-section";
import { StudioListen } from "./studio-listen";
import { StudioStage } from "./studio-stage";
import { StudioVerses, type VerseLine } from "./studio-verses";
import "../../studio.css";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };
const ALIKE = 8;

function meta(id: string, file: StudioFile | null): PageMeta {
  const said = file
    ? `${typeOf(file)} by ${file.credit || "the Submission community"}, to open and download.`
    : "A creative work from the Submission community in WikiSubmission Studio.";
  const shelf = file && isShelf(file.medium) ? file.medium : null;
  const plays = file && previewHref(file);
  const size = file && previewSize(file);
  return {
    kind: "page",
    ...(file && file.state !== "review" ? { index: false } : {}),
    title: file?.title ?? "A file in Studio",
    ...(file ? { shareTitle: `${file.title}, WikiSubmission Studio` } : {}),
    description: (file && file.description.length >= DESCRIPTION.min
      ? file.description
      : said
    ).slice(0, DESCRIPTION.max),
    path: fileHref(file ?? { code: id }),
    image: file
      ? {
          kind: "studio-file",
          id: file.id,
          at: cardMark([file], file.collection?.picture ?? null),
        }
      : { kind: "page", p: "studio" },
    ...(plays && size ? { video: { url: absolute(plays), ...size } } : {}),
    ...(file
      ? {
          breadcrumbs: [
            ["Studio", site.studio],
            ...(shelf ? ([[shelves[shelf], shelfHref(shelf)]] as const) : []),
            [file.title, fileHref(file)],
          ] as const,
        }
      : { index: false }),
  };
}

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  return pageMeta(meta(id, await studioFile(id).catch(() => null)));
}

/** What is said of a file beyond its sentence, by the name each is given on the dashboard. */
function detailsOf(file: StudioFile) {
  const held = file.details;
  if (!held || typeof held !== "object" || Array.isArray(held)) return [];
  const asked = { ...fields[file.medium], ...(file.archival ? archiveFields : {}) };
  return Object.entries(asked).flatMap(([key, [name]]) => {
    const value = held[key];
    // Alternative text is for whoever cannot see the picture, and is read with it.
    return key !== "alt" && typeof value === "string" && value ? [{ key, name, value }] : [];
  });
}

/** A fact's own act, at the trailing edge of its row, so one stands under another. */
const AtEnd = ({ children }: { children: ReactNode }) => (
  <span className="ms-auto shrink-0 ps-sm">{children}</span>
);

/** An ID or an address, whole on one line: it scrolls sideways, fading where more lies past. */
const OneLine = ({ children }: { children: ReactNode }) => (
  <Rail className="flex-1">
    <span className="shrink-0 whitespace-nowrap">{children}</span>
  </Rail>
);

const capital = (s: string) => `${s[0]?.toUpperCase() ?? ""}${s.slice(1)}`;

/** A sound as the site's player holds it. */
const playable = (
  file: Pick<StudioFile, "id" | "code">,
  {
    key = file.id,
    ...said
  }: { key?: string; title: string; by: string; src: string; artwork: string | null },
): Playable => ({
  id: `studio:${key}`,
  slug: file.id,
  title: said.title,
  artists: [],
  artwork: said.artwork,
  src: said.src,
  duration: 0,
  lyrics: false,
  file: { id: file.id, code: file.code, by: said.by },
});

/** A recitation's sura by the verse, with the words recited; null for any other file. */
async function versesOf(file: StudioFile, artwork: string | null) {
  const held = await studioRecitation(file.id).catch((error: unknown) => {
    console.error(`studio verses ${file.id}:`, error);
    return null;
  });
  const sura = held?.suras[0];
  if (!held || !sura?.verses.length) return null;
  const reciter = (await getReciters()).find((r) => r.id === held.reciter);
  const language = isTranslation(reciter?.language) ? reciter.language : null;
  const reading = await getReading(sura.chapter, language ?? DEFAULT_TRANSLATION);
  const words = new Map(reading?.verses.map((v) => [v.verse, language ? v.plain : v.arabic]));
  const { url } = supabaseEnv();
  const verses = sura.verses.map(({ verse, mark }): VerseLine => {
    const src = recitationUrl(url, held.reciter, sura.chapter, verse);
    const key = `${sura.chapter}:${verse}`;
    return {
      key,
      words: words.get(verse) ?? "",
      sound: playable(file, {
        key: `${file.id}:${verse}`,
        title: `Verse ${key}`,
        by: file.title,
        // Its mark changes with the file, so one recorded again is never played from a cache.
        src: `${src}?v=${mark.replace(/\W/g, "")}`,
        artwork,
      }),
      save: `${src}?download=${encodeURIComponent(verseFile(sura.chapter, verse))}`,
      link: absolute(verseRawHref(file.code, sura.chapter, verse)),
    };
  });
  return {
    verses,
    size: sizeOf(sura.verses.reduce((n, v) => n + v.bytes, 0)),
    dir: language ? TRANSLATIONS[language].dir : ("rtl" as const),
    lang: language ? TRANSLATIONS[language].lang : "ar",
  };
}

/** One file: seen or heard whole, saved, credited, and what goes with it. */
export default async function StudioFilePage({ params }: Props) {
  const { id } = await params;
  const file = await studioFile(id);
  if (!file) notFound();
  if (id !== file.code) permanentRedirect(fileHref(file));
  const album = file.album ? await studioAlbum(file.album) : null;
  const cover = album?.picture ?? null;
  const [alike, manages, recitation] = await Promise.all([
    studioAlike(file, ALIKE),
    managesFile(file.id),
    isAudio(file) ? versesOf(file, cover) : null,
  ]);
  // Its neighbors are of its own style; the same thing in another style is a press away.
  const run = album?.files.filter((a) => a.style === file.style) ?? [];
  const at = run.findIndex((a) => a.id === file.id);
  const beside = (step: number) => {
    const next = run[at + step];
    return next ? fileHref(next) : null;
  };
  const styled =
    album && file.place !== null ? album.files.filter((a) => a.place === file.place) : [];
  const save = saveHref(file);
  // Whatever its terms: whoever uses a link is trusted to follow them.
  const link = file.mime ? absolute(rawHref(file)) : null;
  const shelf = isShelf(file.medium) ? file.medium : null;
  // What holds it, as the bar's trail has it: its collection, else its category.
  const up = album
    ? { label: album.title, href: albumHref(album) }
    : shelf
      ? { label: shelves[shelf], href: shelfHref(shelf) }
      : { label: "Studio", href: site.studio };
  // It plays on through its collection, from addresses that last.
  const heard = (a: Pick<StudioFile, "id" | "code" | "title" | "credit">, src: string) =>
    playable(a, { title: a.title, by: album?.title || a.credit, src, artwork: cover });
  const sound = isAudio(file) && file.src ? heard(file, rawHref(file)) : null;
  const after = run.filter(isAudio).map((a) => heard(a, rawHref(a)));
  return (
    <Page>
      <JsonLd page={meta(id, file)} />
      <Bands>
        <Band index={0}>
          <div className="studio-file">
            <div className="studio-file-parts" data-wide={isWide(file) || undefined}>
              <StudioStage file={file} cover={cover} />
              <div className="studio-file-words">
                <VStack spacing="md" alignment="leading">
                  <ButtonLink href={up.href} variant="glass" className="max-w-full">
                    <ChevronGlyph direction="back" className="shrink-0" aria-hidden />
                    <span className="truncate">{up.label}</span>
                  </ButtonLink>
                  <VStack spacing="sm" alignment="leading">
                    <Text as="h1" font="page-title">
                      {file.title}
                    </Text>
                    {file.description ? <Lede width="reading">{file.description}</Lede> : null}
                  </VStack>
                  <StudioMarks language={unsaidLanguage(file.title, album?.language ?? "")} />
                  <HStack spacing="sm" wrap>
                    {sound ? <StudioListen sound={sound} list={after} /> : null}
                    {save && recitation ? (
                      <DownloadMenu
                        size="large"
                        variant="primary"
                        downloads={[
                          {
                            title: "Full chapter",
                            says: `One MP3, ${sizeOf(file.bytes)}`,
                            href: save,
                          },
                          {
                            title: "Separate verses",
                            says: `${plural(recitation.verses.length, "MP3", "MP3s")} in a ZIP, ${recitation.size}`,
                            href: versesSaveHref(file.id),
                          },
                        ]}
                      />
                    ) : save ? (
                      <ButtonLink
                        as="a"
                        size="large"
                        variant="primary"
                        href={save}
                        download={file.filename}
                      >
                        <DownloadGlyph aria-hidden />
                        Download, {sizeOf(file.bytes)}
                      </ButtonLink>
                    ) : null}
                    <SharePage
                      path={fileHref(file)}
                      title={file.title}
                      size="large"
                      brief={Boolean(sound && save)}
                    />
                  </HStack>
                  {styled.length > 1 ? (
                    <HStack spacing="xs" wrap aria-label="Style" role="group">
                      {styled.map((a) => (
                        <ChipLink key={a.id} href={fileHref(a)} selected={a.id === file.id}>
                          {a.style || "Other"}
                        </ChipLink>
                      ))}
                    </HStack>
                  ) : null}
                  {shelf && file.subjects.length ? (
                    <HStack spacing="xs" wrap aria-label="Subjects" role="group">
                      {file.subjects.map((s) => (
                        <ChipLink key={s} href={shelfHref(shelf, s)}>
                          {s}
                        </ChipLink>
                      ))}
                    </HStack>
                  ) : null}
                </VStack>
                <VStack spacing="md">
                  <Facts label="About this file">
                    {album ? (
                      <Fact name="Collection">
                        <TextLink href={albumHref(album, file.style)}>{album.title}</TextLink>
                      </Fact>
                    ) : null}
                    <Fact name="Type">{typeOf(file)}</Fact>
                    {/* AI is said only where a collection's keeper chose its label. */}
                    {file.origin && file.origin !== "generated" ? (
                      <Fact name="Made">{capital(origins[file.origin]?.[1] ?? file.origin)}</Fact>
                    ) : null}
                    <Fact name="Credit">{file.credit}</Fact>
                    {album?.people.length ? (
                      <Fact name="Collaborators">
                        <HStack as="span" spacing="sm" wrap>
                          <PeopleNames people={album.people} />
                        </HStack>
                      </Fact>
                    ) : null}
                    {file.source ? <Fact name="Source">{file.source}</Fact> : null}
                    <Fact name="Terms">
                      <TermsMark terms={termsOf(file)} credit={creditLine(file)} />
                    </Fact>
                    {detailsOf(file).map((d) => (
                      <Fact key={d.key} name={d.name}>
                        {d.value}
                      </Fact>
                    ))}
                    {file.themes.length ? (
                      <Fact name="Themes">{file.themes.join(", ")}</Fact>
                    ) : null}
                    {file.moods.length ? <Fact name="Mood">{file.moods.join(", ")}</Fact> : null}
                    {file.uses.length ? <Fact name="Good for">{file.uses.join(", ")}</Fact> : null}
                    <Fact
                      name="ID"
                      scrolls
                      accessory={
                        <AtEnd>
                          <CopyText text={file.id} label="Copy the ID" />
                        </AtEnd>
                      }
                    >
                      <OneLine>{file.id}</OneLine>
                    </Fact>
                    {link ? (
                      <Fact
                        name="File link"
                        scrolls
                        accessory={
                          <AtEnd>
                            <CopyText text={link} label="Copy the file link" />
                          </AtEnd>
                        }
                      >
                        <OneLine>
                          <TextLink href={rawHref(file)} target="_blank">
                            {link.replace("https://", "")}
                          </TextLink>
                        </OneLine>
                      </Fact>
                    ) : null}
                    {/* For someone who may change the file; nobody else sees it. */}
                    {manages ? (
                      <Fact
                        name="Managed by"
                        accessory={
                          <AtEnd>
                            <ButtonLink href={filePage(file.id)} size="small" variant="glass">
                              Manage
                            </ButtonLink>
                          </AtEnd>
                        }
                      >
                        <HStack as="span" spacing="xs">
                          You
                          <CheckSeal />
                        </HStack>
                      </Fact>
                    ) : null}
                  </Facts>
                </VStack>
              </div>
            </div>
          </div>
          {/* The steps are the file's own, so they stand on its ground, never in a band apart. */}
          {run.length > 1 ? (
            <div className="pt-lg">
              <Pagination
                label={album?.title ?? ""}
                page={at + 1}
                pages={run.length}
                says={`${at + 1} of ${run.length}`}
                previous={beside(-1)}
                next={beside(1)}
              />
            </div>
          ) : null}
        </Band>
        {recitation ? (
          <Band index={1}>
            <StudioVerses verses={recitation.verses} dir={recitation.dir} lang={recitation.lang} />
          </Band>
        ) : null}
        {alike.length ? (
          <Band index={recitation ? 2 : 1}>
            <StudioSection id="studio-alike" title="More like this">
              <StudioRoll things={alike} label="More like this" />
            </StudioSection>
          </Band>
        ) : null}
      </Bands>
    </Page>
  );
}
