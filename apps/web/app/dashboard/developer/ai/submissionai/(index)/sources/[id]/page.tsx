import { atLeast } from "@ws/db";
import { Fact, Facts, Text, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { tabById } from "../../../../../../../../lib/dashboard/tools";
import { count } from "../../../../../../../../lib/format";
import { pageMeta } from "../../../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../../../_frame/access";
import { When } from "../../../../../../_frame/local-time";
import { SheetTitle } from "../../../../../../_frame/sheet-frame";
import { Group } from "../../../../../../_frame/tab-page";
import { sourceHref } from "../../../../links";
import { documentPage, librarySources } from "../../../../reads";
import { stateOf } from "../../../../state";
import { DocumentTable } from "../../../document-table";
import { ReaderSwitch } from "../../../source-list";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  const id = decodeURIComponent((await params).id);
  return pageMeta({
    kind: "page",
    title: `Source ${id}`,
    description:
      "One source of the AI library: what it is and holds, who it reaches, and each document it holds with its switch.",
    path: sourceHref(id),
    index: false,
  });
}

/**
 * One source, in the sheet over the list: what it is and holds as facts, then its documents,
 * found by words and narrowed to those off or not indexed, fifty at a time, each with its switch
 * and, beside its title, a pill where the indexer could not read it. Whether the reader reads is
 * its switch here and in the list; how much its works count is set by their shelves.
 */
export default async function Source({ params }: Params) {
  const id = decodeURIComponent((await params).id);
  const { tool, viewer } = await requireTool("submissionai", sourceHref(id));
  const [sources, first] = await Promise.all([librarySources(), documentPage(id, "", 0)]);
  const source = sources.find((s) => s.id === id);
  if (!source) notFound();
  const editable = atLeast(viewer.role, tool.changes ?? tool.minimum);
  const failed = source.documents_failed ?? 0;
  return (
    <>
      <SheetTitle title={source.title ?? id} caption="Reader" />
      <VStack spacing="lg">
        {source.description ? <Text>{source.description}</Text> : null}
        <Facts label="Source">
          <Fact name="On">
            <ReaderSwitch
              id={id}
              title={source.title ?? id}
              on={stateOf(source) === "on"}
              editable={editable}
            />
          </Fact>
          <Fact name="Passages">{count(source.passages)}</Fact>
          <Fact name="Changed">
            <When iso={source.last_indexed_at} empty="Not indexed yet" />
          </Fact>
          {failed ? (
            <Fact name="Not indexed">
              {failed === 1 ? "One document" : `${count(failed)} documents`}, marked below.
            </Fact>
          ) : null}
          <Fact name="Library" href={tabById("library").href}>
            Works
          </Fact>
        </Facts>
        <Group id="documents" title="Documents">
          <DocumentTable
            source={id}
            first={first}
            total={source.documents ?? 0}
            off={source.documents_off ?? 0}
            notIndexed={failed}
            editable={editable}
          />
        </Group>
      </VStack>
    </>
  );
}
