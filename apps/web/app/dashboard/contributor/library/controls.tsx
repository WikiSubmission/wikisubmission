"use client";

import type { LibrarySection, Row } from "@ws/db";
import { PageSheetFooter } from "@ws/reader";
import {
  AddGlyph,
  Button,
  ButtonLink,
  ChevronGlyph,
  EditGlyph,
  Fact,
  Facts,
  FieldDialog,
  GlyphButton,
  Input,
  Segmented,
  SegmentedItem,
  TextArea,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Failure } from "../../../../components/failure";
import { longDay } from "../../../../lib/format";
import { LIBRARY_KINDS, libraryFormat, libraryLocation } from "../../../../lib/library/labels";
import { EditOnly, useEditAccess } from "../../_frame/edit-access";
import { LiveSwitch } from "../../_frame/live-switch";
import { RecordFacts, type RecordField } from "../../_frame/record-facts";
import { RemoveRecord } from "../../_frame/remove-record";
import { SectionAdd } from "../../_frame/section-add";
import { useUnsaved } from "../../_frame/unsaved";
import { publishWork, removePart, savePart, saveWork, setAiPreface } from "./actions/works";
import { textHref } from "./links";

/** The shelves a work can sit on, each under its section's heading. */
function shelfChoices(sections: LibrarySection[]) {
  return sections.flatMap((s) =>
    s.series.length
      ? s.series.map((series) => ({ value: series.id, label: series.title, group: s.title }))
      : [{ value: s.id, label: s.title, group: s.title }],
  );
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const day = (date: string | null) => (date ? longDay(date) : "Not given");

/**
 * A work's facts, each changed in place: what it is called, who made it, where it sits, what kind
 * it is, when it came out, and what it is about. Every change saves at once.
 */
export function WorkFacts({
  work,
  sections,
}: {
  work: Row<"library_works">;
  sections: LibrarySection[];
}) {
  const router = useRouter();
  const shelves = shelfChoices(sections);
  const fields: Array<RecordField<Row<"library_works">>> = [
    {
      key: "title",
      label: "Title",
      value: (w) => w.title,
      edit: { field: { kind: "text", maxLength: 500 } },
    },
    {
      key: "shelf",
      label: "Shelf",
      value: (w) => w.shelf_id,
      shown: (w) => {
        const s = shelves.find((x) => x.value === w.shelf_id);
        return s ? (s.label === s.group ? s.label : `${s.group}, ${s.label}`) : "None";
      },
      edit: { field: { kind: "choice", options: shelves } },
    },
    {
      key: "format",
      label: "Kind",
      value: (w) => w.format,
      shown: (w) => libraryFormat(w.format),
      edit: {
        field: {
          kind: "choice",
          options: LIBRARY_KINDS.map((k) => ({ value: k.value, label: k.label })),
        },
      },
    },
    {
      key: "published_on",
      label: "Date",
      value: (w) => w.published_on ?? "",
      shown: (w) => day(w.published_on),
      missing: (w) => !w.published_on,
      edit: {
        field: { kind: "date" },
        check: (next) =>
          next && !DATE.test(next) ? "Give the date as year, month and day." : null,
      },
    },
    {
      key: "publisher",
      label: "Publisher",
      value: (w) => w.publisher,
      shown: (w) => w.publisher || "Not given",
      edit: { field: { kind: "text", maxLength: 500 } },
    },
    {
      key: "description",
      label: "About",
      value: (w) => w.description,
      shown: (w) => w.description || "Not given",
      missing: (w) => !w.description,
      edit: {
        field: {
          kind: "paragraph",
          maxLength: 10000,
          placeholder:
            "What the work is and what it argues, for readers. A note for SubmissionAI goes in the AI preface.",
        },
      },
    },
  ];
  return (
    <RecordFacts
      label="Work"
      fields={fields}
      record={work}
      editable
      save={async (key, next) => {
        const why = await saveWork(work.id, work.revision, key, next);
        if (!why) router.refresh();
        return why;
      }}
    />
  );
}

/**
 * Where a work stands for readers and for SubmissionAI, each a switch that acts at once: whether
 * the Library lists it, whether anyone may open it or staff alone, and whether answers may draw on
 * its text. A work linked to a public page or the Quran reader stays public, and says so. AI use
 * and the AI preface, the note the assistant keeps in mind, are an admin's.
 */
export function Publication({
  work,
  publicOnly,
  admin,
}: {
  work: Row<"library_works">;
  publicOnly: boolean;
  admin: boolean;
}) {
  const router = useRouter();
  const set = async (status: string, access: string, allowed: boolean) => {
    const why = await publishWork(work.id, work.revision, status, access, allowed);
    if (!why) router.refresh();
    return why;
  };
  const listed = work.status === "published";
  return (
    <Facts label="Publication">
      <Fact
        name="Listed"
        detail={listed ? "Readers find it in the Library." : "Only staff can find it."}
      >
        <LiveSwitch
          label="Listed"
          value={listed}
          editable
          save={(next) => set(next ? "published" : "unlisted", work.access, work.ai_allowed)}
        />
      </Fact>
      <Fact
        name="Public"
        detail={
          publicOnly && work.access === "public"
            ? "Linked to a public page, so it stays public."
            : work.access === "public"
              ? "Anyone can open it."
              : "Only staff can open it."
        }
      >
        <LiveSwitch
          label="Public"
          value={work.access === "public"}
          editable={!(publicOnly && work.access === "public")}
          save={(next) => set(work.status, next ? "public" : "staff", work.ai_allowed)}
        />
      </Fact>
      <Fact
        name="Use in AI"
        detail={
          work.ai_allowed
            ? "SubmissionAI may draw on its text."
            : "SubmissionAI leaves it out of answers."
        }
      >
        <LiveSwitch
          label="Use in AI"
          value={work.ai_allowed}
          editable={admin}
          save={(next) => set(work.status, work.access, next)}
        />
      </Fact>
      <PrefaceFact work={work} editable={admin} />
    </Facts>
  );
}

/**
 * The AI preface as a setting row: its words beneath its name, and the edit glyph at the trailing
 * end opening the paragraph, the whole row its target, so a long note never widens the switches.
 */
function PrefaceFact({ work, editable }: { work: Row<"library_works">; editable: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(work.ai_preface);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Fact
      name="AI preface"
      detail={
        work.ai_preface || "None. A note SubmissionAI keeps in mind whenever it uses this work."
      }
    >
      {editable ? (
        <>
          <GlyphButton
            aria-label={work.ai_preface ? "Edit the AI preface" : "Add an AI preface"}
            className="records-edit ms-auto"
            onClick={() => {
              setDraft(work.ai_preface);
              setWhy(null);
              setOpen(true);
            }}
          >
            {work.ai_preface ? <EditGlyph /> : <AddGlyph />}
          </GlyphButton>
          <FieldDialog
            open={open}
            onClose={() => setOpen(false)}
            title="AI preface"
            note="SubmissionAI keeps this in mind whenever it uses this work in an answer. Readers never see it."
            canSave={draft.trim() !== work.ai_preface}
            busy={pending}
            error={why}
            onSave={() =>
              start(async () => {
                const refused = await setAiPreface(work.id, work.revision, draft).catch(
                  () => "Not saved. Your note is still here.",
                );
                setWhy(refused);
                if (!refused) {
                  setOpen(false);
                  router.refresh();
                }
              })
            }
          >
            <TextArea
              aria-label="AI preface"
              placeholder="For example: a summary written for readers, not his own words."
              data-autofocus
              rows={5}
              maxLength={2000}
              value={draft}
              disabled={pending}
              onChange={(e) => setDraft(e.target.value)}
            />
          </FieldDialog>
        </>
      ) : null}
    </Fact>
  );
}

/**
 * One part of a work's text on a page of its own: where it sits, then its words, closed to someone
 * who may only read. The sheet's foot holds Remove at the leading end, then the parts on either
 * side, so a text is read and mended in a run rather than a part at a time by way of its list, and
 * Save at the trailing end once something differs. A step to another part, or back to the list,
 * asks first while what was typed is unsaved.
 */
export function PartEditor({
  work,
  part,
  previous,
  next,
}: {
  work: Row<"library_works">;
  part: Row<"library_text_parts">;
  /** The parts on either side, where there is one: the address and the words of its step. */
  previous?: { href: string; label: string } | undefined;
  next?: { href: string; label: string } | undefined;
}) {
  const router = useRouter();
  const editable = useEditAccess();
  const [body, setBody] = useState(part.body);
  const [time, setTime] = useState(String(part.start_seconds ?? 0));
  const [page, setPage] = useState(part.page ?? "");
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const changed =
    body !== part.body || time !== String(part.start_seconds ?? 0) || page !== (part.page ?? "");
  const valid =
    !!body.trim() &&
    (part.location_kind !== "time" ||
      (!!time.trim() &&
        Number.isFinite(Number(time)) &&
        Number(time) >= 0 &&
        (part.end_seconds === null || Number(time) <= part.end_seconds))) &&
    (part.location_kind !== "page" || !!page.trim());
  // Not while its own save is on the way: that goes on through the router and loses nothing.
  useUnsaved(editable && changed && !pending);
  return (
    <VStack spacing="sm">
      {part.location_kind === "time" ? (
        <Input
          aria-label="Starts at, in seconds"
          placeholder="Starts at, in seconds"
          type="number"
          min={0}
          value={time}
          readOnly={!editable}
          onChange={(e) => setTime(e.target.value)}
        />
      ) : null}
      {part.location_kind === "page" ? (
        <Input
          aria-label="Page"
          placeholder="Page"
          value={page}
          readOnly={!editable}
          onChange={(e) => setPage(e.target.value)}
        />
      ) : null}
      <TextArea
        aria-label="Text"
        rows={14}
        value={body}
        readOnly={!editable}
        onChange={(e) => setBody(e.target.value)}
      />
      {why ? <Failure why={why} /> : null}
      <PageSheetFooter>
        <div className="me-auto">
          <RemoveRecord
            label="Remove part"
            note={`${libraryLocation(part)} will be gone from the text.`}
            remove={() => removePart(work.id, work.revision, part.position)}
            back={textHref(work.id)}
          />
        </div>
        {previous ? (
          <ButtonLink href={previous.href}>
            <ChevronGlyph direction="back" aria-hidden />
            {previous.label}
          </ButtonLink>
        ) : null}
        {next ? (
          <ButtonLink href={next.href}>
            {next.label}
            <ChevronGlyph aria-hidden />
          </ButtonLink>
        ) : null}
        <EditOnly>
          <Button
            variant="primary"
            disabled={!changed || !valid || pending}
            onClick={() =>
              start(async () => {
                const refused = await savePart(work.id, work.revision, part.position, {
                  body,
                  location_kind: part.location_kind,
                  page: part.location_kind === "page" ? page : part.page,
                  start_seconds: part.location_kind === "time" ? Number(time) : part.start_seconds,
                  end_seconds: part.end_seconds,
                  speaker: part.speaker,
                });
                setWhy(refused);
                if (!refused) router.refresh();
              })
            }
          >
            Save
          </Button>
        </EditOnly>
      </PageSheetFooter>
    </VStack>
  );
}

const PLACES = [
  { value: "paragraph", label: "Paragraph" },
  { value: "page", label: "Page" },
  { value: "time", label: "Timestamp" },
] as const;

/**
 * A part of text added by hand: where it sits (a paragraph, a page, or a moment in a recording),
 * then the page or the second it starts at, then the words.
 */
export function AddText({ work, glyph = false }: { work: Row<"library_works">; glyph?: boolean }) {
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<string>(work.format === "recording" ? "time" : "paragraph");
  const [place, setPlace] = useState("");
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const begin = () => {
    setOpen(true);
    setWhy(null);
  };
  const canSave =
    !!body.trim() &&
    (kind === "paragraph" ||
      (kind === "page"
        ? !!place.trim()
        : !!place.trim() && Number.isFinite(Number(place)) && Number(place) >= 0));
  return (
    <EditOnly>
      {glyph ? (
        <SectionAdd label="Add text" onClick={begin} />
      ) : (
        <Button onClick={begin}>Add text</Button>
      )}
      <FieldDialog
        title="Add text"
        open={open}
        onClose={() => setOpen(false)}
        canSave={canSave}
        busy={pending}
        error={why}
        saveLabel="Add"
        onSave={() =>
          start(async () => {
            const refused = await savePart(work.id, work.revision, -1, {
              body,
              location_kind: kind,
              ...(kind === "page"
                ? { page: place.trim() }
                : kind === "time"
                  ? { start_seconds: Number(place) }
                  : {}),
            }).catch(() => "Not saved. Your text is still here.");
            setWhy(refused);
            if (!refused) {
              setOpen(false);
              setBody("");
              setPlace("");
              router.refresh();
            }
          })
        }
      >
        <Segmented aria-label="Where it sits" className="self-start">
          {PLACES.map((p) => (
            <SegmentedItem
              key={p.value}
              as="button"
              type="button"
              selected={kind === p.value}
              disabled={pending}
              onClick={() => setKind(p.value)}
            >
              {p.label}
            </SegmentedItem>
          ))}
        </Segmented>
        {kind !== "paragraph" ? (
          <Input
            aria-label={kind === "time" ? "Starts at, in seconds" : "Page"}
            placeholder={kind === "time" ? "Starts at, in seconds" : "Page"}
            type={kind === "time" ? "number" : "text"}
            inputMode={kind === "time" ? "numeric" : undefined}
            min={kind === "time" ? 0 : undefined}
            value={place}
            disabled={pending}
            onChange={(e) => setPlace(e.target.value)}
          />
        ) : null}
        <TextArea
          aria-label="Text"
          placeholder="Text"
          data-autofocus
          rows={6}
          value={body}
          disabled={pending}
          onChange={(e) => setBody(e.target.value)}
        />
      </FieldDialog>
    </EditOnly>
  );
}
