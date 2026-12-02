import { HStack, Pill, Table, TableRow } from "@ws/ui";
import { workHref } from "../links";

/**
 * The works a topic or an author holds, as a table of titles, each with its section in a pill
 * beside it so the section shows on a phone too and the row needs no column for it.
 */
export function FiledWorks({
  works,
  empty,
}: {
  works: Array<{ id: string | null; title: string | null; section_title: string | null }>;
  empty: string;
}) {
  return (
    <Table label="Works" columns={[{ key: "title", header: "Title", name: true }]} empty={empty}>
      {works.map((w) => (
        <TableRow
          key={w.id}
          href={workHref(w.id ?? "")}
          cells={{
            title: w.section_title ? (
              <HStack spacing="xs" className="min-w-0">
                <span className="min-w-0 truncate">{w.title}</span>
                <Pill size="small" className="shrink-0">
                  {w.section_title}
                </Pill>
              </HStack>
            ) : (
              w.title
            ),
          }}
        />
      ))}
    </Table>
  );
}
