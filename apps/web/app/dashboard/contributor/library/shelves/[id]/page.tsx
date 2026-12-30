import { libraryCounts, libraryShelves } from "@ws/db";
import { PageSheetFooter } from "@ws/reader";
import { ButtonLink, Table, TableRow, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { authClient } from "../../../../../../lib/auth/server";
import { addressed } from "../../../../../../lib/dashboard/codes";
import { toolById } from "../../../../../../lib/dashboard/tools";
import { count, plural } from "../../../../../../lib/format";
import { requireTool } from "../../../../_frame/access";
import { RemoveRecord } from "../../../../_frame/remove-record";
import { SheetTitle } from "../../../../_frame/sheet-frame";
import { Group } from "../../../../_frame/tab-page";
import { removeShelf } from "../../actions/shelves";
import { shelfHref } from "../../links";
import { ShelfFacts } from "../shelf-facts";

/**
 * One shelf: its facts, its series if it is a section, and the way to its works. Remove, at the
 * leading end of the foot, takes an empty shelf away; one that holds works or series stays.
 */
export default async function ShelfPage({ params }: { params: Promise<{ id: string }> }) {
  await requireTool("library-shelves");
  const id = await addressed("library_shelves", (await params).id);
  const db = await authClient();
  const [sections, counts] = await Promise.all([libraryShelves(db), libraryCounts(db)]);
  const all = sections.flatMap((s) => [s, ...s.series]);
  const shelf = all.find((s) => s.id === id);
  if (!shelf) notFound();
  const section = sections.find((s) => s.id === (shelf.parent_id ?? shelf.id));
  const series = !shelf.parent_id ? (section?.series ?? []) : [];
  const held = counts[shelf.id] ?? 0;
  const works = new URLSearchParams({
    section: section?.slug ?? shelf.slug,
    ...(shelf.parent_id ? { shelf: shelf.slug } : {}),
  });
  return (
    <>
      <SheetTitle
        title={shelf.title}
        caption={shelf.parent_id ? `A series in ${section?.title ?? "a section"}` : "A section"}
      />
      <PageSheetFooter>
        {!held && !series.length ? (
          <div className="me-auto">
            <RemoveRecord
              label={shelf.parent_id ? "Remove series" : "Remove section"}
              note={`${shelf.title} holds nothing, and will be gone from the Library.`}
              remove={removeShelf.bind(null, shelf.id)}
              back={toolById("library-shelves").href}
            />
          </div>
        ) : null}
        <ButtonLink href={`${toolById("library-works").href}?${works}`}>
          {held ? `See its ${plural(held, "work", "works")}` : "See its works"}
        </ButtonLink>
      </PageSheetFooter>
      <VStack spacing="lg">
        <ShelfFacts shelf={shelf} />
        {series.length ? (
          <Group id="series" title="Series">
            <Table
              label="Series"
              columns={[
                { key: "title", header: "Series", name: true },
                { key: "works", header: "Works", kind: "mono", alignment: "trailing" },
              ]}
            >
              {series.map((s) => (
                <TableRow
                  key={s.id}
                  href={shelfHref(s)}
                  cells={{ title: s.title, works: count(counts[s.id]) }}
                />
              ))}
            </Table>
          </Group>
        ) : null}
      </VStack>
    </>
  );
}
