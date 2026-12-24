import { site } from "@ws/site";
import { absolute } from "@ws/site/meta";
import {
  Band,
  Bands,
  ButtonLink,
  ChipLink,
  DownloadGlyph,
  Fact,
  Facts,
  HStack,
  Lede,
  Page,
  Pagination,
  Text,
  TextLink,
  VStack,
} from "@ws/ui";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { CopyText } from "../../../../components/copy-text";
import { SharePage } from "../../../../components/share-page";
import { StudioMarks } from "../../../../components/studio/studio-marks";
import { JsonLd } from "../../../../lib/meta/json-ld";
import { DESCRIPTION, type PageMeta, pageMeta } from "../../../../lib/meta/page-meta";
import {
  albumHref,
  archiveFields,
  creditLine,
  fields,
  fileHref,
  isShelf,
  linkable,
  origins,
  rawHref,
  type StudioFile,
  saveHref,
  shelfHref,
  shelves,
  sizeOf,
  TERMS_HREF,
  termMarks,
  typeOf,
} from "../../../../lib/studio";
import { studioAlbum, studioAlike, studioFile } from "../../../../lib/studio/catalog";
import { StudioRoll } from "../../studio-roll";
import { StudioSection } from "../../studio-section";
import { StudioStage } from "./studio-stage";
import "../../studio.css";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };
const ALIKE = 8;

function meta(id: string, file: StudioFile | null): PageMeta {
  const said = `${file?.title ?? "A file"} in WikiSubmission's Studio, to see and save for your own projects.`;
  const shelf = file && isShelf(file.medium) ? file.medium : null;
  return {
    kind: "page",
    title: file?.title ?? "A file in Studio",
    description: (file && file.description.length >= DESCRIPTION.min
      ? file.description
      : said
    ).slice(0, DESCRIPTION.max),
    path: fileHref(id),
    image: file ? { kind: "studio-file", id } : { kind: "page", p: "studio" },
    ...(file
      ? {
          breadcrumbs: [
            ["Studio", site.studio],
            ...(shelf ? ([[shelves[shelf], shelfHref(shelf)]] as const) : []),
            [file.title, fileHref(id)],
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

const capital = (s: string) => `${s[0]?.toUpperCase() ?? ""}${s.slice(1)}`;

/** One file: seen or heard whole, saved, credited, and what goes with it. */
export default async function StudioFilePage({ params }: Props) {
  const { id } = await params;
  const file = await studioFile(id);
  if (!file) notFound();
  const [alike, album] = await Promise.all([
    studioAlike(file, ALIKE),
    file.album ? studioAlbum(file.album) : null,
  ]);
  // Its neighbors are of its own style; the same thing in another style is a press away.
  const run = album?.files.filter((a) => a.style === file.style) ?? [];
  const at = run.findIndex((a) => a.id === file.id);
  const beside = (step: number) => {
    const next = run[at + step];
    return next ? fileHref(next.id) : null;
  };
  const styled =
    album && file.place !== null ? album.files.filter((a) => a.place === file.place) : [];
  const save = saveHref(file);
  const link = linkable(file) ? absolute(rawHref(file)) : null;
  const shelf = isShelf(file.medium) ? file.medium : null;
  return (
    <Page>
      <JsonLd page={meta(id, file)} />
      <Bands>
        <Band index={0}>
          <div className="studio-file">
            <div className="studio-file-parts">
              <StudioStage file={file} />
              <div className="studio-file-words">
                <VStack spacing="md" alignment="leading">
                  <VStack spacing="sm" alignment="leading">
                    <Text as="h1" font="page-title">
                      {file.title}
                    </Text>
                    {file.description ? <Lede width="reading">{file.description}</Lede> : null}
                  </VStack>
                  <StudioMarks
                    ai={file.origin === "generated"}
                    of={file}
                    credit={creditLine(file)}
                  />
                  <HStack spacing="sm" wrap>
                    {save ? (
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
                    <SharePage path={fileHref(file.id)} title={file.title} size="large" />
                  </HStack>
                  {styled.length > 1 ? (
                    <HStack spacing="xs" wrap aria-label="Style" role="group">
                      {styled.map((a) => (
                        <ChipLink key={a.id} href={fileHref(a.id)} selected={a.id === file.id}>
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
                <Facts label="About this file">
                  {album ? (
                    <Fact name="Collection">
                      <TextLink href={albumHref(album.id, file.style)}>{album.title}</TextLink>
                    </Fact>
                  ) : null}
                  <Fact name="Type">{typeOf(file)}</Fact>
                  {file.origin && file.origin !== "generated" ? (
                    <Fact name="Made">{capital(origins[file.origin]?.[1] ?? file.origin)}</Fact>
                  ) : null}
                  <Fact name="Credit">{file.credit}</Fact>
                  {file.source ? <Fact name="Source">{file.source}</Fact> : null}
                  {termMarks(file) ? null : (
                    <Fact name="Terms" href={TERMS_HREF}>
                      {file.terms}
                    </Fact>
                  )}
                  {detailsOf(file).map((d) => (
                    <Fact key={d.key} name={d.name}>
                      {d.value}
                    </Fact>
                  ))}
                  {file.themes.length ? <Fact name="Themes">{file.themes.join(", ")}</Fact> : null}
                  {file.moods.length ? <Fact name="Mood">{file.moods.join(", ")}</Fact> : null}
                  {file.uses.length ? <Fact name="Good for">{file.uses.join(", ")}</Fact> : null}
                  <Fact
                    name="ID"
                    long
                    accessory={
                      <AtEnd>
                        <CopyText text={file.id} label="Copy the ID" />
                      </AtEnd>
                    }
                  >
                    {file.id}
                  </Fact>
                  {link ? (
                    <Fact
                      name="File link"
                      long
                      accessory={
                        <AtEnd>
                          <CopyText text={link} label="Copy the file link" />
                        </AtEnd>
                      }
                    >
                      <TextLink href={rawHref(file)} target="_blank">
                        {link.replace("https://", "")}
                      </TextLink>
                    </Fact>
                  ) : null}
                </Facts>
              </div>
            </div>
          </div>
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
        {alike.length ? (
          <Band index={1}>
            <StudioSection id="studio-alike" title="More like this">
              <StudioRoll files={alike} label="More like this" />
            </StudioSection>
          </Band>
        ) : null}
      </Bands>
    </Page>
  );
}
