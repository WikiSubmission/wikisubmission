import { atLeast } from "@ws/db";
import { Fact, Facts, TextLink, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { authClient } from "../../../../../../../../../../lib/auth/server";
import { addressed } from "../../../../../../../../../../lib/dashboard/codes";
import { pageMeta } from "../../../../../../../../../../lib/meta/page-meta";
import { everyRow } from "../../../../../../../../../../lib/rows";
import { requireTool } from "../../../../../../../../_frame/access";
import { LiveSwitch } from "../../../../../../../../_frame/live-switch";
import { When } from "../../../../../../../../_frame/local-time";
import { SheetTitle } from "../../../../../../../../_frame/sheet-frame";
import { Group } from "../../../../../../../../_frame/tab-page";
import { setDocumentEnabled } from "../../../../../../actions";
import { documentHref, sourceHref } from "../../../../../../links";
import { PassageTable } from "./passage-table";

type Params = { params: Promise<{ id: string; doc: string }> };

export async function generateMetadata({ params }: Params) {
  const { id, doc } = await params;
  return pageMeta({
    kind: "page",
    title: `Document ${doc}`,
    description:
      "One document of the AI library: whether it is on, any indexing error, and every passage it holds.",
    path: documentHref(decodeURIComponent(id), { code: doc }),
    index: false,
  });
}

/**
 * One document, a page within its source's sheet, with back to the source: its switch, its key
 * and address, when it was indexed or why it could not be, then every passage it holds, in order, with the
 * quality each was given. The passages are read a page at a time past the API's row cap, since
 * a book by page holds more than one page of them, and the table finds words among all of them.
 */
export default async function Document({ params }: Params) {
  const { id: sourceId, doc } = await params;
  const source = decodeURIComponent(sourceId);
  const { tool, viewer } = await requireTool("submissionai", documentHref(source, { code: doc }));
  const id = await addressed("ai_documents", doc);
  const db = await authClient();
  const [found, passages] = await Promise.all([
    db
      .from("ai_documents")
      .select(
        "id, source_id, title, key, url, enabled, indexed_at, last_error, last_error_at, source:ai_sources(title)",
      )
      .eq("id", id)
      .eq("source_id", source)
      .maybeSingle(),
    everyRow(
      (from, to) =>
        db
          .from("ai_passages")
          .select("id, position, locator, body, quality")
          .eq("document_id", id)
          .order("position")
          .order("id")
          .range(from, to),
      "passages",
    ),
  ]);
  if (found.error) throw new Error(`document: ${found.error.message}`);
  const d = found.data;
  if (!d) notFound();
  const sourceTitle = d.source?.title ?? source;
  return (
    <>
      <SheetTitle
        title={d.title}
        caption={sourceTitle}
        back={{ label: sourceTitle, href: sourceHref(source) }}
      />
      <VStack spacing="lg">
        <Facts label="Document">
          <Fact name="On">
            <LiveSwitch
              label={`${d.title} on`}
              value={d.enabled}
              editable={atLeast(viewer.role, tool.changes ?? tool.minimum)}
              save={setDocumentEnabled.bind(null, id)}
            />
          </Fact>
          <Fact name="Key">{d.key}</Fact>
          {d.url ? (
            <Fact name="Address">
              <TextLink href={d.url} target="_blank" rel="noreferrer" font="subhead">
                {d.url}
              </TextLink>
            </Fact>
          ) : null}
          <Fact name="Indexed">
            <When iso={d.indexed_at} />
          </Fact>
          {d.last_error ? (
            <>
              <Fact name="Not indexed">
                <When iso={d.last_error_at} empty="Yes" />
              </Fact>
              <Fact name="Why" long>
                {d.last_error}
              </Fact>
            </>
          ) : null}
        </Facts>
        <Group id="passages" title="Passages">
          <PassageTable passages={passages} />
        </Group>
      </VStack>
    </>
  );
}
