import { atLeast, isUuid, libraryShelves, libraryText, libraryWork } from "@ws/db";
import { PageSheetFooter } from "@ws/reader";
import {
  ArrowOutGlyph,
  ButtonLink,
  EmptyState,
  Facts,
  HStack,
  Option,
  OptionList,
  VStack,
} from "@ws/ui";
import { notFound } from "next/navigation";
import { authClient } from "../../../../../lib/auth/server";
import { toolById } from "../../../../../lib/dashboard/tools";
import { count, plural } from "../../../../../lib/format";
import { linkHostable, linkKindFor } from "../../../../../lib/library/files";
import { libraryLocation, libraryReader } from "../../../../../lib/library/labels";
import { requireTool } from "../../../_frame/access";
import { NeedList } from "../../../_frame/need-list";
import { RemoveRecord } from "../../../_frame/remove-record";
import { SheetTitle } from "../../../_frame/sheet-frame";
import { SheetViews } from "../../../_frame/sheet-views";
import { Group } from "../../../_frame/tab-page";
import { removeWork } from "../actions/works";
import { AddText, Publication, WorkFacts } from "../controls";
import { AddLabel, WorkLabels } from "../label-controls";
import { partHref, textHref } from "../links";
import { AddPosition, WorkPositions } from "../positions/position-controls";
import { AttachResource, HostFootnote, ReadText, SourceFact } from "../resource-controls";

/** How many parts of the text the work's sheet shows before All text. */
const PREVIEW = 6;

/**
 * One work, in the sheet over the list, every part of it changed in place: its facts, then where
 * it stands for readers and SubmissionAI, its credits, its topics, then its sources and text, and
 * its positions. Its public page is at the trailing end of the sheet's foot; Remove, a
 * developer's, at the leading end.
 */
export default async function WorkPage({ params }: { params: Promise<{ id: string }> }) {
  const { viewer } = await requireTool("library-works");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const db = await authClient();
  const [{ work, resources, topics, authors }, sections, text, positions] = await Promise.all([
    libraryWork(db, id),
    libraryShelves(db),
    libraryText(db, id, 1, PREVIEW),
    db
      .from("ai_positions")
      .select("id,statement,state")
      .eq("work_id", id)
      .order("created_at", { ascending: false })
      .limit(500),
  ]);
  if (positions.error) throw positions.error;
  if (!work) notFound();
  const shelf = sections.flatMap((s) => [s, ...s.series]).find((s) => s.id === work.shelf_id);
  const section = sections.find((s) => s.id === shelf?.parent_id) ?? shelf;
  const place =
    shelf && section && shelf.id !== section.id
      ? `${section.title}, ${shelf.title}`
      : (shelf?.title ?? "");
  const seen = work.status === "published" && work.access === "public";
  const publicOnly = !!work.domain_ref || resources.some((r) => r.url?.startsWith("https://"));
  // The first file kept, whose text the Text group reads where the work has none yet.
  const kept = resources.find((r) => r.storage_path);
  const reader = libraryReader(work.domain_ref);
  // What the work still lacks, said at the head of its sheet, whichever view is open. A work
  // kept out of AI is a choice and is not among them.
  const lacking = [
    work.attention ? { id: "check", where: "Check", words: work.attention } : null,
    resources.some((r) => r.storage_path)
      ? null
      : { id: "file", where: "File", words: "No copy is kept here" },
    authors.length ? null : { id: "credit", where: "Credit", words: "Not credited" },
    work.description ? null : { id: "about", where: "About", words: "No description" },
    !reader && !text.parts.length
      ? { id: "text", where: "Text", words: "None yet, so SubmissionAI cannot read it" }
      : null,
  ].filter((need) => need !== null);
  return (
    <>
      <SheetTitle
        title={work.title}
        caption={`${place} · ${work.status === "published" ? (work.access === "public" ? "Listed" : "Staff only") : "Unlisted"}`}
      />
      <PageSheetFooter>
        {atLeast(viewer.role, "developer") ? (
          <div className="me-auto">
            <RemoveRecord
              label="Remove work"
              note={`${work.title} and its text will be gone from the Library. Its kept files stay in storage.`}
              remove={removeWork.bind(null, work.id)}
              back={toolById("library-works").href}
            />
          </div>
        ) : null}
        {seen ? (
          <ButtonLink href={`/library/work/${work.slug}`} target="_blank" rel="noreferrer">
            <ArrowOutGlyph aria-hidden />
            Public page
          </ButtonLink>
        ) : null}
      </PageSheetFooter>
      <VStack spacing="lg">
        <NeedList label="What it still needs" needs={lacking} />
        <SheetViews
          label="Parts of the work"
          views={[
            {
              id: "details",
              label: "Details",
              content: (
                <VStack spacing="lg">
                  <WorkFacts work={work} sections={sections} />
                  <Group id="publication" title="Publication">
                    <Publication
                      work={work}
                      publicOnly={publicOnly}
                      admin={atLeast(viewer.role, "admin")}
                    />
                  </Group>
                  <Group
                    id="authors"
                    title="Credits"
                    action={
                      authors.length ? (
                        <AddLabel
                          kind="author"
                          work={work.id}
                          taken={authors.map((a) => a.id)}
                          glyph
                        />
                      ) : undefined
                    }
                  >
                    <WorkLabels kind="author" work={work.id} labels={authors} />
                  </Group>
                  <Group
                    id="topics"
                    title="Topics"
                    action={
                      topics.length ? (
                        <AddLabel
                          kind="topic"
                          work={work.id}
                          taken={topics.map((t) => t.id)}
                          glyph
                        />
                      ) : undefined
                    }
                  >
                    <WorkLabels
                      kind="topic"
                      work={work.id}
                      labels={topics.map((t) => ({ id: t.id, name: t.title }))}
                    />
                  </Group>
                </VStack>
              ),
            },
            {
              id: "sources",
              label: "Sources",
              count: count(resources.length),
              content: (
                <VStack spacing="lg">
                  <Group
                    id="sources"
                    title="Sources"
                    action={resources.length ? <AttachResource work={work} glyph /> : undefined}
                  >
                    {resources.length ? (
                      <VStack spacing="sm">
                        <Facts label="Sources">
                          {[...resources]
                            .sort((a, b) => Number(!a.storage_path) - Number(!b.storage_path))
                            .map((r) => (
                              <SourceFact
                                key={r.id}
                                work={work}
                                resource={r}
                                editable
                                hosted={resources.filter((x) => x.storage_path).map((x) => x.kind)}
                                parts={text.total}
                              />
                            ))}
                        </Facts>
                        {resources.some((r) => r.storage_path) ? null : (
                          <HostFootnote
                            work={work}
                            link={resources.find((r) => linkHostable(r.url))?.id}
                            recording={resources.some((r) => linkKindFor(r.url ?? "") === "video")}
                          />
                        )}
                      </VStack>
                    ) : (
                      <EmptyState action={<AttachResource work={work} />}>
                        No file or link yet.
                      </EmptyState>
                    )}
                  </Group>
                  <Group
                    id="text"
                    title="Text"
                    action={
                      !reader && text.parts.length ? <AddText work={work} glyph /> : undefined
                    }
                  >
                    {text.parts.length ? (
                      <VStack spacing="md">
                        <OptionList aria-label="Text">
                          {text.parts.map((p) => (
                            <Option
                              key={p.id}
                              href={partHref(work.id, p.position)}
                              title={libraryLocation(p)}
                              subtitle={p.body.slice(0, 200)}
                              opens
                            />
                          ))}
                        </OptionList>
                        {text.total > PREVIEW ? (
                          <ButtonLink href={textHref(work.id)} className="self-start">
                            {`All ${plural(text.total, "part", "parts")}`}
                          </ButtonLink>
                        ) : null}
                      </VStack>
                    ) : reader ? (
                      <EmptyState
                        action={<ButtonLink href={reader}>Open in the Quran reader</ButtonLink>}
                      >
                        This text is read and corrected in the Quran reader.
                      </EmptyState>
                    ) : (
                      // A kept file reads its text from here, where the text will stand; a file that
                      // could not be read says why on its own row among the sources.
                      <EmptyState
                        action={
                          kept ? (
                            <HStack spacing="sm" wrap>
                              <ReadText work={work} resource={kept} />
                              <AddText work={work} />
                            </HStack>
                          ) : (
                            <AddText work={work} />
                          )
                        }
                      >
                        No text yet.
                      </EmptyState>
                    )}
                  </Group>
                </VStack>
              ),
            },
            {
              id: "positions",
              label: "Positions",
              count: count(positions.data?.length ?? 0),
              // The one group in its view, so the segment chosen is its heading.
              content: (
                <VStack spacing="md">
                  <WorkPositions work={work.id} positions={positions.data ?? []} />
                  {positions.data?.length ? (
                    <HStack spacing="sm">
                      <AddPosition work={work.id} glyph />
                    </HStack>
                  ) : null}
                </VStack>
              ),
            },
          ]}
        />
      </VStack>
    </>
  );
}
