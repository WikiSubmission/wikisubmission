import { isUuid } from "@ws/db";
import { ButtonLink, Fact, Facts, HStack, Table, TableRow, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { toolById } from "../../../../../../lib/dashboard/tools";
import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { creditLine, genreHref } from "../../../../../../lib/music";
import { requireTool } from "../../../../_frame/access";
import { EditableFact } from "../../../../_frame/editable-fact";
import { RemoveRecord } from "../../../../_frame/remove-record";
import { SheetTitle } from "../../../../_frame/sheet-frame";
import { removeGenre, setGenre } from "../../actions";
import { genreSheet, trackSheet } from "../../links";
import { genreRecord, trackLines } from "../../reads";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  return pageMeta({
    kind: "page",
    title: "Genre",
    description:
      "One genre: its name, as the bar above the music shows it, and the tracks filed under it.",
    path: genreSheet((await params).id),
    index: false,
  });
}

/** One genre in the sheet: its name, its tracks, its page, and the way to remove it. */
export default async function GenreSheet({ params }: Params) {
  const id = (await params).id;
  await requireTool("music-genres", genreSheet(id));
  if (!isUuid(id)) notFound();
  const [g, tracks] = await Promise.all([genreRecord(id), trackLines({ genre: id })]);
  if (!g) notFound();
  return (
    <>
      <SheetTitle title={g.name} />
      <VStack spacing="lg">
        <Facts label="Genre">
          <Fact name="Name">
            <EditableFact
              label="Name"
              value={g.name}
              editable
              field={{ kind: "text", maxLength: 60 }}
              save={setGenre.bind(null, id)}
            />
          </Fact>
        </Facts>
        <Table
          label="Tracks"
          columns={[
            { key: "title", header: "Track" },
            { key: "artist", header: "Artist" },
          ]}
          empty="No tracks yet."
        >
          {tracks.map((s) => (
            <TableRow
              key={s.id}
              href={trackSheet(s.id)}
              cells={{ title: s.title, artist: creditLine(s.artists) }}
            />
          ))}
        </Table>
        <HStack spacing="sm" wrap>
          {tracks.some((s) => s.published) ? (
            <ButtonLink href={genreHref(g.slug)}>See its page</ButtonLink>
          ) : null}
          <RemoveRecord
            label="Remove genre"
            note={tracks.length ? "Its tracks stay, with no genre." : "The genre is removed."}
            remove={removeGenre.bind(null, id)}
            back={toolById("music-genres").href}
          />
        </HStack>
      </VStack>
    </>
  );
}
