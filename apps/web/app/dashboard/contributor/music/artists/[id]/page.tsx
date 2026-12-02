import { isUuid } from "@ws/db";
import { ButtonLink, clock, Fact, Facts, HStack, Table, TableRow, VStack } from "@ws/ui";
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
 * One artist in the sheet: their name and bio, their picture (the backdrop of their page), their tracks,
 * and at the foot the way to their page and, once no track is theirs, to remove them.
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
          <Fact name="Bio" detail="Shown under About on their page.">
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
        <Group
          id="picture"
          title="Picture"
          note="Behind their name on their page, and their tracks' artwork where a track has no cover."
        >
          <ArtistPicture
            id={id}
            name={a.name}
            src={a.image_path ? musicUrl(supabaseEnv().url, a.image_path) : null}
          />
        </Group>
        <Table
          label="Tracks"
          columns={[
            { key: "title", header: "Track" },
            { key: "length", header: "Length", kind: "mono", alignment: "trailing" },
            { key: "state", header: "State", alignment: "trailing" },
          ]}
          empty="No tracks yet."
        >
          {tracks.map((s) => (
            <TableRow
              key={s.id}
              href={trackSheet(s.id)}
              cells={{
                title: s.title,
                length: s.audio_path ? clock(s.duration) : "None",
                state: s.published ? "Published" : "Not published",
              }}
            />
          ))}
        </Table>
        <HStack spacing="sm" wrap>
          {tracks.some((s) => s.published) ? (
            <ButtonLink href={artistHref(a.slug)}>See their page</ButtonLink>
          ) : null}
          {tracks.length ? null : (
            <RemoveRecord
              label="Remove artist"
              note="The artist and their picture are removed."
              remove={removeArtist.bind(null, id)}
              back={toolById("music-artists").href}
            />
          )}
        </HStack>
      </VStack>
    </>
  );
}
