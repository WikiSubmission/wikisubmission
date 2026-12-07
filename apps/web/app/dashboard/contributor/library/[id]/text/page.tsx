import { isUuid, libraryText, libraryWork } from "@ws/db";
import { Option, OptionList, Pagination, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { authClient } from "../../../../../../lib/auth/server";
import { plural } from "../../../../../../lib/format";
import { libraryLocation } from "../../../../../../lib/library/labels";
import { requireTool } from "../../../../_frame/access";
import { SheetTitle } from "../../../../_frame/sheet-frame";
import { Group } from "../../../../_frame/tab-page";
import { AddText } from "../../controls";
import { partHref, textHref, workHref } from "../../links";

/** A work's whole text, a page at a time, each part opening on a page of its own. */
export default async function TextPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  await requireTool("library-works");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const db = await authClient();
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const [{ work }, text] = await Promise.all([libraryWork(db, id), libraryText(db, id, page)]);
  if (!work) notFound();
  return (
    <>
      <SheetTitle
        title="Text"
        caption={`${work.title} · ${plural(text.total, "part", "parts")}`}
        back={{ href: workHref(id), label: work.title }}
      />
      <Group
        id="text"
        title="Parts"
        action={work.domain_ref ? undefined : <AddText work={work} glyph />}
      >
        <VStack spacing="md">
          <OptionList aria-label="Text">
            {text.parts.map((p) => (
              <Option
                key={p.id}
                href={partHref(id, p.position)}
                // Every part says its number, the one a quote is added by, whatever else places
                // it (a page, a time).
                title={
                  libraryLocation(p) === `Part ${p.position + 1}`
                    ? libraryLocation(p)
                    : `Part ${p.position + 1}, ${libraryLocation(p).toLowerCase()}`
                }
                subtitle={p.body.slice(0, 200)}
                opens
              />
            ))}
          </OptionList>
          {text.pages > 1 ? (
            <Pagination
              label="Text pages"
              page={text.page}
              pages={text.pages}
              previous={text.page > 1 ? textHref(id, text.page - 1) : null}
              next={text.page < text.pages ? textHref(id, text.page + 1) : null}
            />
          ) : null}
        </VStack>
      </Group>
    </>
  );
}
