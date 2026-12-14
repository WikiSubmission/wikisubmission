import "server-only";

import { BrandGlyph, HStack, Pill, Table, TableRow, Text } from "@ws/ui";
import type { ReactNode } from "react";
import { plural } from "../../../../lib/format";
import { When } from "../../_frame/local-time";
import { TrailAside } from "../../_frame/tool-panel";
import { defaultTitle, isLivePlatform, PLATFORM_BRAND, PLATFORMS } from "./fields";
import { editionHref } from "./links";
import { editionRows } from "./reads";

/**
 * Every edition of the apps, app by app, the newest version first, a draft marked as one. A row opens the
 * edition's sheet. `add` stands in the empty state before the first, and at the trail's trailing
 * end once there are some, as Announcements does.
 */
export async function EditionTable({ add }: { add: ReactNode }) {
  const rows = await editionRows();
  return (
    <>
      {add && rows.length ? <TrailAside>{add}</TrailAside> : null}
      <Table
        label="Editions"
        columns={[
          { key: "version", header: "Version", kind: "mono", size: "fit" },
          { key: "title", header: "Edition" },
          { key: "app", header: "App", size: "fit" },
          { key: "features", header: "Features", size: "fit", wide: true },
          { key: "when", header: "Published", kind: "mono", size: "fit", wide: true },
        ]}
        empty="No editions yet."
        emptyAction={add}
      >
        {rows.map((e) => (
          <TableRow
            key={e.id}
            href={editionHref(e.id)}
            cells={{
              version: e.version,
              title: e.title || defaultTitle(e.version),
              app: isLivePlatform(e.platform) ? (
                <HStack spacing="xs">
                  <BrandGlyph brand={PLATFORM_BRAND[e.platform]} size="text" />
                  <Text as="span">{PLATFORMS[e.platform]}</Text>
                </HStack>
              ) : (
                e.platform
              ),
              features: plural(e.features.length, "feature", "features"),
              when: e.published_at ? (
                <When iso={e.published_at} />
              ) : (
                <Pill size="small">Draft</Pill>
              ),
            }}
          />
        ))}
      </Table>
    </>
  );
}
