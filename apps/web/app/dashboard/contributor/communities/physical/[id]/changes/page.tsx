import { COMMUNITY_ID } from "@ws/db";
import { Table, TableRow, Text, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { pageMeta } from "../../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../../_frame/access";
import { When } from "../../../../../_frame/local-time";
import { SheetTitle } from "../../../../../_frame/sheet-frame";
import { revertEdit } from "../../../actions/community";
import { HISTORY, historyOf } from "../../../history";
import { changesHref, communityHref } from "../../../links";
import { community } from "../../../reads";
import { RevertEdit } from "../revert-edit";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  const id = decodeURIComponent((await params).id);
  return pageMeta({
    kind: "page",
    title: "Changes",
    description:
      "Every change to a community, its gatherings, its contacts and its locations, in order.",
    path: changesHref(id),
    index: false,
  });
}

/**
 * A community's changes, a page within its sheet opened from the clock in the sheet's bar, with
 * back to the community: every logged edit to it, its gatherings, and the contacts and locations
 * it lists, newest first, the latest thirty, each in words with who made it and when beneath, so
 * a phone keeps both, and Revert on each that still stands.
 */
export default async function ChangesPage({ params }: Params) {
  const id = decodeURIComponent((await params).id);
  await requireTool("physical", changesHref(id));
  if (!COMMUNITY_ID.test(id)) notFound();
  const [c, history] = await Promise.all([community(id), historyOf(id)]);
  if (!c) notFound();
  return (
    <>
      <SheetTitle
        title="Changes"
        caption={c.name}
        back={{ label: c.name, href: communityHref(c.id) }}
      />
      <Table
        label="Changes"
        columns={[
          { key: "what", header: "Change", size: "grow", wrap: true },
          { key: "revert", header: "", kind: "control", alignment: "trailing" },
        ]}
        empty="No changes yet."
        footer={history.length === HISTORY ? `The latest ${HISTORY} changes` : undefined}
      >
        {history.map((e) => (
          <TableRow
            key={e.id}
            cells={{
              what: (
                <VStack as="span" spacing="xs" alignment="leading">
                  <span>{e.what}</span>
                  <Text as="span" font="caption" color="secondary">
                    {e.by}, <When iso={e.at} />
                  </Text>
                </VStack>
              ),
              revert: e.revertible ? (
                <RevertEdit revert={revertEdit.bind(null, c.id, e.id)} />
              ) : null,
            }}
          />
        ))}
      </Table>
    </>
  );
}
