"use client";

import type { LibrarySection, libraryText, libraryWork } from "@ws/db";
import { ButtonLink, EmptyState, Facts, HStack, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef } from "react";
import { tried } from "../../../../lib/dashboard/refusals";
import { toolById } from "../../../../lib/dashboard/tools";
import { longDay, plural } from "../../../../lib/format";
import { linkHostable, linkKindFor } from "../../../../lib/library/files";
import {
  LIBRARY_KINDS,
  libraryDate,
  libraryFormat,
  libraryReader,
} from "../../../../lib/library/labels";
import { namesOf } from "../../../../lib/names";
import {
  Flow,
  FlowBody,
  FlowIntro,
  FlowName,
  FlowPart,
  FlowProse,
  FlowStanding,
  FlowText,
  type FlowWord,
  UNLISTED_SAYS,
  useFlow,
} from "../../_frame/flow";
import { NeedList } from "../../_frame/need-list";
import { PublicPage } from "../../_frame/public-page";
import { creditAuthor } from "./actions/authors";
import { publishWork, removeWork, saveWork, setAiPreface } from "./actions/works";
import { AddText } from "./controls";
import { AddLabel, WorkLabels } from "./label-controls";
import { textHref, worksHref } from "./links";
import { dayFrom, readable } from "./naming";
import { AddPosition, WorkPositions } from "./positions/position-controls";
import { AttachResource, HostFootnote, ReadText, SourceFact } from "./resource-controls";
import { PartRows } from "./text";

type Held = Awaited<ReturnType<typeof libraryWork>>;
type Work = NonNullable<Held["work"]>;

interface WorkProps {
  work: Work;
  resources: Held["resources"];
  topics: Held["topics"];
  authors: Held["authors"];
  sections: LibrarySection[];
  text: Pick<Awaited<ReturnType<typeof libraryText>>, "parts" | "total">;
  positions: Parameters<typeof WorkPositions>[0]["positions"];
  /** The people most often credited, offered where nobody is yet. */
  people: readonly { id: string; name: string }[];
  /** AI use and the preface are an admin's; removing a work is a developer's. */
  admin: boolean;
  removes: boolean;
}

/**
 * One work, on a page of its own: what it is as a sentence whose words are changed where they
 * stand, what it is about, then its sources, its text, and what it is filed under. There is no
 * Save, and nothing here has to be said before it is live.
 */
export function WorkPage(props: WorkProps) {
  return (
    <Flow>
      <Page {...props} />
    </Flow>
  );
}

const STANDINGS = [
  { value: "live", label: "Live", says: "Readers find it in the Library", live: true },
  { value: "unlisted", label: "Unlisted", says: UNLISTED_SAYS },
  { value: "staff", label: "Staff only", says: "Only staff can open it" },
];

/** Where a shelf is, as the dashboard says it: its section, then its series. */
const placeOf = (section: LibrarySection, series?: { title: string }) =>
  series ? `${section.title}, ${series.title}` : section.title;

/** A work's revision as it stands now, so an Undo pressed after another save is not refused. */
function useRevision(work: Work) {
  const now = useRef(work.revision);
  useEffect(() => {
    now.current = work.revision;
  }, [work.revision]);
  return now;
}

function Page(props: WorkProps) {
  const { work, resources, topics, authors, sections, text, positions } = props;
  const { editable, run } = useFlow();
  const router = useRouter();
  const revision = useRevision(work);
  const section = sections.find(
    (s) => s.id === work.shelf_id || s.series.some((x) => x.id === work.shelf_id),
  );
  const series = section?.series.find((s) => s.id === work.shelf_id);
  const home = section ? worksHref(section.slug, series?.slug) : toolById("library-works").href;
  const place = section ? placeOf(section, series) : "";
  const above = useMemo(() => (place ? [{ label: place, href: home }] : undefined), [place, home]);
  const parts = useSentence(props, revision);

  const standing =
    work.access === "staff" ? "staff" : work.status === "published" ? "live" : "unlisted";
  // A work linked to a public page or the Quran reader cannot be kept to staff.
  const open = !!work.domain_ref || resources.some((r) => r.url?.startsWith("https://"));
  const stand = (next: string) => {
    const put = (status: string, access: string) =>
      publishWork(work.id, revision.current, status, access, work.ai_allowed);
    const save =
      next === "staff"
        ? put(work.status, "staff")
        : put(next === "live" ? "published" : "unlisted", "public");
    const said = STANDINGS.find((s) => s.value === next)?.label.toLowerCase();
    void run(save, `${work.title} is ${said}`, () => put(work.status, work.access));
  };
  const kept = resources.filter((r) => r.storage_path);
  const reader = libraryReader(work.domain_ref);

  return (
    <FlowBody
      name={
        <FlowIntro
          name={
            <FlowName
              label="Title"
              value={work.title}
              above={above}
              save={(title) => saveWork(work.id, revision.current, "title", title)}
            />
          }
          parts={parts}
          acts={
            <>
              <FlowStanding
                value={standing}
                choices={
                  open && standing !== "staff"
                    ? STANDINGS.filter((s) => s.value !== "staff")
                    : STANDINGS
                }
                choose={stand}
                remove={
                  props.removes
                    ? {
                        label: "Delete work",
                        note: `${work.title} and its text will be gone from the Library. Its kept files stay in storage.`,
                        remove: () => removeWork(work.id),
                        onRemoved: () => router.push(home, { scroll: false }),
                      }
                    : undefined
                }
              />
              {standing === "live" ? (
                <PublicPage size="large" href={`/library/work/${work.slug}`} />
              ) : null}
            </>
          }
        />
      }
    >
      <NeedList
        label="To check"
        needs={work.attention ? [{ id: "check", where: "Check", words: work.attention }] : []}
      />
      <FlowText
        title="About"
        value={work.description}
        placeholder="What the work is and what it argues, for readers"
        save={(about) => saveWork(work.id, revision.current, "description", about)}
      />
      <FlowPart
        title="Sources"
        add={resources.length ? <AttachResource work={work} glyph /> : undefined}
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
                    hosted={kept.map((x) => x.kind)}
                    parts={text.total}
                  />
                ))}
            </Facts>
            {kept.length ? null : (
              <HostFootnote
                work={work}
                link={resources.find((r) => linkHostable(r.url))?.id}
                recording={resources.some((r) => linkKindFor(r.url ?? "") === "video")}
              />
            )}
          </VStack>
        ) : (
          <EmptyState action={<AttachResource work={work} />}>No file or link yet.</EmptyState>
        )}
      </FlowPart>
      <FlowPart
        title="Text"
        href={text.parts.length ? textHref(work) : undefined}
        add={!reader && text.parts.length ? <AddText work={work} glyph /> : undefined}
      >
        <WorkText work={work} text={text} kept={kept} reader={reader} />
      </FlowPart>
      <div id="credits" className="under-bars">
        <FlowPart
          title="Credits"
          add={
            authors.length ? (
              <AddLabel kind="author" work={work.id} taken={authors.map((a) => a.id)} glyph />
            ) : undefined
          }
        >
          <WorkLabels kind="author" work={work.id} labels={authors} />
        </FlowPart>
      </div>
      <FlowPart
        title="Topics"
        add={
          topics.length ? (
            <AddLabel kind="topic" work={work.id} taken={topics.map((t) => t.id)} glyph />
          ) : undefined
        }
      >
        <WorkLabels
          kind="topic"
          work={work.id}
          labels={topics.map((t) => ({ id: t.id, code: t.code, name: t.title }))}
        />
      </FlowPart>
      <FlowPart
        title="Positions"
        add={positions.length ? <AddPosition work={work.id} glyph /> : undefined}
      >
        <WorkPositions work={work.id} positions={positions} />
      </FlowPart>
      {(editable && props.admin) || work.ai_preface ? (
        <FlowPart title="AI preface">
          <FlowProse
            label="AI preface"
            value={work.ai_preface}
            still={!props.admin}
            placeholder="A note SubmissionAI keeps in mind whenever it uses this work. Readers never see it"
            save={(note) => setAiPreface(work.id, revision.current, note)}
          />
        </FlowPart>
      ) : null}
    </FlowBody>
  );
}

/** The first of a work's text, or how it comes to have some, in words that fit what its file is. */
function WorkText({
  work,
  text,
  kept,
  reader,
}: Pick<WorkProps, "work" | "text"> & { kept: Held["resources"]; reader: string | null }) {
  if (text.parts.length)
    return (
      <VStack spacing="md">
        <PartRows work={work} parts={text.parts} />
        {text.total > text.parts.length ? (
          <ButtonLink href={textHref(work)} className="self-start">
            {`All ${plural(text.total, "part", "parts")}`}
          </ButtonLink>
        ) : null}
      </VStack>
    );
  if (reader)
    return (
      <EmptyState action={<ButtonLink href={reader}>Open in the Quran reader</ButtonLink>}>
        This text is read and corrected in the Quran reader.
      </EmptyState>
    );
  const file = kept.find(readable);
  return (
    <EmptyState
      action={
        <HStack spacing="sm" wrap>
          <AddText work={work} />
          {file ? <ReadText work={work} resource={file} /> : null}
        </HStack>
      }
    >
      {file ? "No text yet." : "Optional. A transcript or typed text can be added."}
    </EmptyState>
  );
}

/** What a work is, as sentences whose words are pressed to change them. */
function useSentence(
  { work, authors, sections, people, admin }: WorkProps,
  revision: { readonly current: number },
): Array<string | FlowWord> {
  const { run } = useFlow();
  /** Saves one fact and offers the way back. */
  const keep = async (key: string, next: string, was: string) => {
    const why = await tried(saveWork(work.id, revision.current, key, next));
    if (!why)
      void run(Promise.resolve(null), "Saved", () => saveWork(work.id, revision.current, key, was));
    return why;
  };
  const shelves = sections.flatMap((s) =>
    s.series.length
      ? s.series.map((x) => ({ value: x.id, label: placeOf(s, x) }))
      : [{ value: s.id, label: placeOf(s) }],
  );
  const kind = libraryFormat(work.format).toLowerCase();
  const day = work.published_on ?? "";
  const publisher = work.publisher;
  return [
    /^[aeiou]/.test(kind) ? "An " : "A ",
    {
      key: "format",
      text: kind,
      value: work.format,
      choices: LIBRARY_KINDS.map((k) => ({ value: k.value, label: k.label })),
      save: (v) => keep("format", v, work.format),
    },
    " in ",
    {
      key: "shelf",
      text: shelves.find((s) => s.value === work.shelf_id)?.label ?? "no shelf",
      value: work.shelf_id,
      choices: shelves,
      save: (v) => keep("shelf", v, work.shelf_id),
    },
    ". ",
    authors.length
      ? {
          key: "credit",
          text: `Credited to ${namesOf(authors.map((a) => a.name))}`,
          // Several people in several roles are changed where they are listed.
          opens: () =>
            document
              .getElementById("credits")
              ?.scrollIntoView({ block: "start", behavior: "smooth" }),
        }
      : {
          key: "credit",
          text: "No credit yet",
          ...(people.length
            ? { choices: people.map((p) => ({ value: p.id, label: p.name })) }
            : {}),
          ask: { prompt: "Who made it?", more: "Someone else" },
          save: async (v, said) => {
            const made = await tried(creditAuthor(work.id, said ? null : v, said ? v : ""));
            return typeof made === "string" ? made : "error" in made ? (made.error ?? null) : null;
          },
        },
    ". ",
    {
      key: "published_on",
      text: day ? `Published ${libraryDate(day, work.format)}` : "No date yet",
      ...(day
        ? {
            value: day,
            choices: [
              { value: day, label: longDay(day) },
              { value: "", label: "No date" },
            ],
          }
        : {}),
      ask: {
        prompt: "When was it published? October 5, 1973, or only the month or year",
        more: "Another date",
        ...(day ? { value: longDay(day) } : {}),
      },
      save: async (v, said) => {
        const next = said ? dayFrom(v) : v;
        return next === null
          ? "Write the month in words, as in October 5, 1973."
          : keep("published_on", next, day);
      },
    },
    ". ",
    {
      key: "publisher",
      text: publisher ? `From ${publisher}` : "No publisher given",
      ...(publisher
        ? {
            value: publisher,
            choices: [
              { value: publisher, label: publisher },
              { value: "", label: "No publisher" },
            ],
          }
        : {}),
      ask: { prompt: "Who published it?", more: "Another publisher", value: publisher },
      save: (v) => keep("publisher", v, publisher),
    },
    ". SubmissionAI ",
    {
      key: "ai",
      text: work.ai_allowed ? "may draw on it" : "leaves it out",
      still: !admin,
      value: work.ai_allowed ? "yes" : "no",
      choices: [
        { value: "yes", label: "May draw on it" },
        { value: "no", label: "Leaves it out" },
      ],
      save: async (v) =>
        publishWork(work.id, revision.current, work.status, work.access, v === "yes"),
    },
    ".",
  ];
}
