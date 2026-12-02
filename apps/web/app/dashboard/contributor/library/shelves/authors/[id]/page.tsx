import { isUuid } from "@ws/db";
import { PageSheetFooter } from "@ws/reader";
import { VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { authClient } from "../../../../../../../lib/auth/server";
import { toolById } from "../../../../../../../lib/dashboard/tools";
import { requireTool } from "../../../../../_frame/access";
import { RemoveRecord } from "../../../../../_frame/remove-record";
import { SheetTitle } from "../../../../../_frame/sheet-frame";
import { Group } from "../../../../../_frame/tab-page";
import { removeAuthor } from "../../../actions/authors";
import { FiledWorks } from "../../filed-works";
import { AuthorFacts } from "../../shelf-facts";

/** One author: the name, the works credited to it, and Remove, which takes it off them all. */
export default async function AuthorPage({ params }: { params: Promise<{ id: string }> }) {
  await requireTool("library-shelves");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const db = await authClient();
  const [author, works] = await Promise.all([
    db.from("library_authors").select("*").eq("id", id).maybeSingle(),
    db
      .from("library_catalog")
      .select("id,title,author,section_title")
      .contains("author_ids", [id])
      .order("title")
      .limit(200),
  ]);
  if (author.error) throw author.error;
  if (works.error) throw works.error;
  if (!author.data) notFound();
  return (
    <>
      <SheetTitle title={author.data.name} caption="An author" />
      <PageSheetFooter>
        <div className="me-auto">
          <RemoveRecord
            label="Remove"
            note={`${author.data.name} will be gone, and the works credited to it uncredited. The works stay.`}
            remove={removeAuthor.bind(null, id)}
            back={toolById("library-shelves").href}
          />
        </div>
      </PageSheetFooter>
      <VStack spacing="lg">
        <AuthorFacts author={author.data} />
        <Group id="works" title="Works">
          <FiledWorks
            works={works.data ?? []}
            empty="Nothing is credited to it yet. Add it from a work's sheet."
          />
        </Group>
      </VStack>
    </>
  );
}
