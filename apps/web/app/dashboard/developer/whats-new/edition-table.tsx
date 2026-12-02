import "server-only";

import { Pill, Table, TableRow, Text } from "@ws/ui";
import type { ReactNode } from "react";
import { plural } from "../../../../lib/format";
import { When } from "../../_frame/local-time";
import { defaultTitle } from "./fields";
import { editionHref } from "./links";
import { editionRows } from "./reads";

/**
 * Every edition of the app, the newest version first, a draft marked as one. A row opens the
 * edition's sheet.
 */
export async function EditionTable({ add }: { add: ReactNode }) {
  const rows = await editionRows();
  return (
    <Table
      label="Editions"
      columns={[
        { key: "version", header: "Version", kind: "mono", size: "fit" },
        { key: "title", header: "Edition" },
        { key: "features", header: "Features", size: "fit", wide: true },
        { key: "when", header: "Published", kind: "mono", size: "fit", wide: true },
      ]}
      empty="No editions yet. An edition is what a version of the app brought, shown once after updating."
      emptyAction={add}
    >
      {rows.map((e) => (
        <TableRow
          key={e.id}
          href={editionHref(e.id)}
          cells={{
            version: e.version,
            title: e.title || defaultTitle(e.version),
            features: plural(e.features.length, "feature", "features"),
            when: e.published_at ? (
              <When iso={e.published_at} />
            ) : (
              <Pill size="small">
                <Text as="span" font="badge" color="secondary">
                  Draft
                </Text>
              </Pill>
            ),
          }}
        />
      ))}
    </Table>
  );
}
