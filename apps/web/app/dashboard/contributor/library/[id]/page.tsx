import { atLeast, libraryShelves, libraryText, libraryWork } from "@ws/db";
import { notFound } from "next/navigation";
import { authClient } from "../../../../../lib/auth/server";
import { addressed } from "../../../../../lib/dashboard/codes";
import { requireTool, toolMeta } from "../../../_frame/access";
import { WorkPage } from "../work";

/** How many parts of the text the work's page shows before All text. */
const PREVIEW = 6;
/** How many people are offered where a work has no credit. */
const OFFERED = 8;

export const metadata = toolMeta("library-works");

/** One work, on a page of its own. */
export default async function LibraryWorkPage({ params }: { params: Promise<{ id: string }> }) {
  const { viewer } = await requireTool("library-works");
  const id = await addressed("library_works", (await params).id);
  const db = await authClient();
  const [{ work, resources, topics, authors }, sections, text, positions] = await Promise.all([
    libraryWork(db, id),
    libraryShelves(db),
    libraryText(db, id, 1, PREVIEW),
    db
      .from("ai_positions")
      .select("id,code,statement,state")
      .eq("work_id", id)
      .order("created_at", { ascending: false })
      .limit(500),
  ]);
  if (positions.error) throw positions.error;
  if (!work) notFound();
  const { data: credited } = authors.length
    ? { data: null }
    : await db.from("library_authors").select("id,name,library_work_authors(count)").limit(500);
  const people = (credited ?? [])
    .map((a) => ({ id: a.id, name: a.name, works: a.library_work_authors[0]?.count ?? 0 }))
    .sort((a, b) => b.works - a.works)
    .slice(0, OFFERED)
    .map(({ id: person, name }) => ({ id: person, name }));
  return (
    <WorkPage
      key={id}
      work={work}
      resources={resources}
      topics={topics}
      authors={authors}
      sections={sections}
      text={{ parts: text.parts, total: text.total }}
      positions={positions.data ?? []}
      people={people}
      admin={atLeast(viewer.role, "admin")}
      removes={atLeast(viewer.role, "developer")}
    />
  );
}
