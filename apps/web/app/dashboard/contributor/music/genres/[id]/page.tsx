import { isUuid } from "@ws/db";
import { notFound } from "next/navigation";
import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import { GenrePage } from "../../genre";
import { genrePage } from "../../links";
import { genreLines, trackLines } from "../../reads";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  return pageMeta({
    kind: "page",
    title: "Genre",
    description:
      "One genre tracks are filed under: where it stands among the others, how the studio writes in it, and its tracks.",
    path: genrePage((await params).id),
    index: false,
  });
}

export default async function Genre({ params }: Params) {
  const { id } = await params;
  await requireTool("music-genres", genrePage(id));
  if (!isUuid(id)) notFound();
  const [genres, tracks] = await Promise.all([genreLines(), trackLines({ genre: id })]);
  const genre = genres.find((g) => g.id === id);
  if (!genre) notFound();
  return <GenrePage key={id} genre={genre} order={genres.map((g) => g.id)} tracks={tracks} />;
}
