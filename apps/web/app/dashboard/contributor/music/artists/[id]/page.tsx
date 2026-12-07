import { isUuid } from "@ws/db";
import { PageSheetFooter } from "@ws/reader";
import {
  ArrowOutGlyph,
  ButtonLink,
  clock,
  Fact,
  Facts,
  HStack,
  Pill,
  Table,
  TableRow,
  VStack,
} from "@ws/ui";
import { notFound } from "next/navigation";
import { supabaseEnv } from "../../../../../../lib/auth/env";
import { toolById } from "../../../../../../lib/dashboard/tools";
import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { artistHref, musicUrl } from "../../../../../../lib/music";
import { requireTool } from "../../../../_frame/access";
import { EditableFact } from "../../../../_frame/editable-fact";
import { RemoveRecord } from "../../../../_frame/remove-record";
import { SheetTitle } from "../../../../_frame/sheet-frame";
import { Group } from "../../../../_frame/tab-page";
import { removeArtist, setArtist } from "../../actions";
import { ArtistPicture } from "../../files";
import { artistSheet, trackSheet } from "../../links";
import { artistRecord, trackLines } from "../../reads";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  return pageMeta({
    kind: "page",
    title: "Artist",
    description:
      "One artist: their name, their picture and the bio their page shows, and the tracks they are credited on.",
    path: artistSheet((await params).id),
    index: false,
  });
}

/**
 * One artist in the sheet: their name and bio, their picture (the backdrop of their page), their
 * tracks, Not live after the title of one listeners do not hear, and at the foot, once no track is
 * theirs, the way to remove them and, once one of theirs is live, their page on the site.
 */
export default async function ArtistSheet({ params }: Params) {
  const id = (await params).id;
  await requireTool("music-artists", artistSheet(id));
  if (!isUuid(id)) notFound();
  const [a, tracks] = await Promise.all([artistRecord(id), trackLines({ artist: id })]);
  if (!a) notFound();
  return (
    <>
      <SheetTitle title={a.name} />
      <PageSheetFooter>
        {tracks.length ? null : (
          <div className="me-auto">
            <RemoveRecord
              label="Remove artist"
              note="The artist and their picture are removed."
              remove={removeArtist.bind(null, id)}
              back={toolById("music-artists").href}
            />
          </div>
        )}
        {tracks.some((s) => s.published) ? (
          <ButtonLink href={artistHref(a.slug)} target="_blank" rel="noreferrer">
            <ArrowOutGlyph aria-hidden />
            Public page
          </ButtonLink>
        ) : null}
      </PageSheetFooter>
      <VStack spacing="lg">
        <Facts label="Artist">
          <Fact name="Name">
            <EditableFact
              label="Name"
              value={a.name}
              editable
              field={{ kind: "text", maxLength: 120 }}
              save={setArtist.bind(null, id, "name")}
            />
          </Fact>
          <Fact name="Bio">
            <EditableFact
              label="Bio"
              value={a.bio}
              shown={a.bio || "None"}
              editable
              field={{ kind: "paragraph", maxLength: 2000 }}
              save={setArtist.bind(null, id, "bio")}
            />
          </Fact>
        </Facts>
        <Group id="picture" title="Picture">
          <ArtistPicture
            id={id}
            name={a.name}
            src={a.image_path ? musicUrl(supabaseEnv().url, a.image_path) : null}
          />
        </Group>
        <Group id="tracks" title="Tracks">
          <Table
            label="Tracks"
            columns={[
              { key: "title", header: "Track", name: true, wrap: true },
              { key: "length", header: "Length", kind: "mono", alignment: "trailing" },
            ]}
            empty="No tracks yet."
          >
            {tracks.map((s) => (
              <TableRow
                key={s.id}
                href={trackSheet(s.id)}
                cells={{
                  title: (
                    <HStack as="span" spacing="xs" wrap>
                      <span className="min-w-0 text-pretty">{s.title}</span>
                      {s.published ? null : <Pill size="small">Not live</Pill>}
                    </HStack>
                  ),
                  length: s.audio_path ? clock(s.duration) : "None",
                }}
              />
            ))}
          </Table>
        </Group>
      </VStack>
    </>
  );
}
