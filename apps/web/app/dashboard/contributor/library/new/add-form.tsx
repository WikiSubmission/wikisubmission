"use client";

import type { LibrarySection } from "@ws/db";
import { PageSheetFooter } from "@ws/reader";
import {
  Button,
  ButtonLink,
  Fact,
  Facts,
  Input,
  Segmented,
  SegmentedItem,
  Select,
  Switch,
  Text,
  TextArea,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { type ReactNode, useRef, useState, useTransition } from "react";
import { Failure } from "../../../../../components/failure";
import { NOT_SAVED } from "../../../../../content/errors";
import { linkKindFor } from "../../../../../lib/library/files";
import { LIBRARY_KINDS } from "../../../../../lib/library/labels";
import { StepBar, StepButtons, useFlow } from "../../../_frame/compose";
import { addWork, type FirstCredit, finishWork, type SourceInput } from "../actions/works";
import { extractText, FILE_TYPES, storeFile } from "../files";
import { CreditPicker } from "../label-controls";
import { LINK_KINDS } from "../resource-controls";

/** An added work's parts that did not go through, to try again, and why. */
type Left = {
  work: string;
  href: string;
  credit: FirstCredit | null;
  source: SourceInput | null;
  /** The source's row once added, for reading its text. */
  resource: string | null;
  /** Whether the file's text is still to be read into the work. */
  reading: boolean;
  problems: string[];
};

/** A field's name above it, and the field. */
function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <VStack spacing="xs">
      <Text as="label" htmlFor={htmlFor} font="label">
        {label}
      </Text>
      {children}
    </VStack>
  );
}

const ADD_STEPS = [
  { id: "work", title: "Work" },
  { id: "details", title: "Details" },
  { id: "source", title: "Source" },
  { id: "review", title: "Review" },
] as const;

/**
 * A work added in four steps (Work, Details, Source, Review), as a track and a notice are, where
 * it had been one long form: where it goes, what it is called, what kind it is, who made it (an
 * author there is or a new one, in the role they had) and when, what it is about, and the file or link it comes from. Add, at the trailing end of the
 * sheet's foot, keeps the file, adds the work, reads the file's text into it, and opens it. A
 * credit, source or reading that fails once the work exists is said, with the work to open and a
 * retry of only what failed, since adding again would make a second work.
 */
export function AddWorkForm({
  sections,
  shelf: initialShelf,
  formats,
  cancelHref,
}: {
  /** Where Cancel goes: the Works list. */
  cancelHref: string;
  sections: LibrarySection[];
  shelf: string;
  /** The kind each shelf mostly holds, which a work added to it starts as. */
  formats: Record<string, string>;
}) {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const [shelf, setShelf] = useState(initialShelf);
  const [format, setFormat] = useState(formats[initialShelf] ?? "document");
  const [title, setTitle] = useState("");
  const [credit, setCredit] = useState<FirstCredit | null>(null);
  const [date, setDate] = useState("");
  const [about, setAbout] = useState("");
  const [from, setFrom] = useState<"file" | "link" | "none">("file");
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [linkKind, setLinkKind] = useState("original");
  const [listed, setListed] = useState(true);
  const [step, setStep] = useState("");
  const [why, setWhy] = useState<string | null>(null);
  const [left, setLeft] = useState<Left | null>(null);
  const [pending, start] = useTransition();
  const locked = pending || !!left;
  const dated = !date || /^\d{4}-\d{2}-\d{2}$/.test(date);
  const sourced =
    from === "none" || (from === "file" ? !!file : /^https:\/\/\S+\.\S+/.test(url.trim()));
  const ready = !!title.trim() && !!shelf && dated && sourced;
  // The steps: what the work is, when and what about, where it comes from, and a last look. Each
  // opens once those before it are done.
  const flow = useFlow(ADD_STEPS, {
    work: !!title.trim() && !!shelf,
    details: dated,
    source: sourced,
    review: ready,
  });
  const at = flow.step;
  const submit = () =>
    start(async () => {
      setWhy(null);
      let source: SourceInput | null = null;
      if (from === "file" && file) {
        setStep("Keeping the file");
        const stored = await storeFile(file);
        if (typeof stored === "string") {
          setStep("");
          return setWhy(stored);
        }
        source = stored;
      } else if (from === "link") {
        source = {
          kind: linkKind,
          label: LINK_KINDS.find((k) => k.value === linkKind)?.name ?? "Original source",
          url: url.trim(),
        };
      }
      setStep("Adding the work");
      const added = await addWork(
        { title, shelf, format, credit, published_on: date, description: about, listed },
        source,
      ).catch(() => ({ error: "Not added. Try again." }));
      if ("error" in added) {
        setStep("");
        return setWhy(added.error);
      }
      await settle(added, !!source?.storage_path, null);
    });
  const retry = () =>
    start(async () => {
      if (!left) return;
      setWhy(null);
      setStep("Trying again");
      const done = await finishWork(left.work, left.credit, left.source).catch(() => ({
        error: NOT_SAVED,
      }));
      if ("error" in done) {
        setStep("");
        return setWhy(done.error);
      }
      await settle(done, left.reading, left.resource);
    });
  /** Reads the file's text where it is still to be read, then opens the work, or says what failed. */
  const settle = async (
    done: Omit<Left, "reading" | "resource"> & { resource: string | null; revision: number },
    reading: boolean,
    kept: string | null,
  ) => {
    const resource = done.resource ?? kept;
    const problems = [...done.problems];
    let unread = reading;
    if (reading && resource) {
      setStep("Reading its text");
      const failed = await extractText(done.work, resource, done.revision).catch(
        () => "The text could not be read. Try again.",
      );
      if (failed) problems.push(`Its text was not read: ${failed}`);
      else unread = false;
    }
    setStep("");
    if (!problems.length) return router.push(done.href, { scroll: false });
    setLeft({ ...done, resource, reading: unread, problems });
  };
  return (
    <VStack spacing="lg">
      <StepBar steps={ADD_STEPS} step={at} open={flow.open} disabled={locked} onGo={flow.go} />
      {at === "work" ? (
        <VStack spacing="lg">
          <Field label="Shelf" htmlFor="add-shelf">
            <Select
              id="add-shelf"
              size="large"
              className="self-start"
              value={shelf}
              disabled={locked}
              onChange={(e) => {
                setShelf(e.target.value);
                setFormat(formats[e.target.value] ?? format);
              }}
            >
              {sections.map((s) =>
                s.series.length ? (
                  <optgroup key={s.id} label={s.title}>
                    {s.series.map((series) => (
                      <option key={series.id} value={series.id}>
                        {series.title}
                      </option>
                    ))}
                  </optgroup>
                ) : (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ),
              )}
            </Select>
          </Field>
          <Field label="Title" htmlFor="add-title">
            <Input
              id="add-title"
              data-autofocus
              maxLength={500}
              value={title}
              disabled={locked}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>
          <Field label="Kind" htmlFor="add-kind">
            <Segmented id="add-kind" aria-label="Kind" className="self-start">
              {LIBRARY_KINDS.map((k) => (
                <SegmentedItem
                  key={k.value}
                  as="button"
                  type="button"
                  selected={format === k.value}
                  disabled={locked}
                  onClick={() => setFormat(k.value)}
                >
                  {k.label}
                </SegmentedItem>
              ))}
            </Segmented>
          </Field>
          <Field label="Credits" htmlFor="add-author">
            <CreditPicker id="add-author" pending={locked} onChange={setCredit} />
          </Field>
        </VStack>
      ) : null}
      {at === "details" ? (
        <VStack spacing="lg">
          <Field label="Date" htmlFor="add-date">
            <Input
              id="add-date"
              type="date"
              value={date}
              disabled={locked}
              onChange={(e) => setDate(e.target.value)}
            />
            {!dated ? (
              <Text font="caption" color="danger">
                Give the date as year, month and day.
              </Text>
            ) : null}
          </Field>
          <Field label="About" htmlFor="add-about">
            <TextArea
              id="add-about"
              rows={3}
              placeholder="Optional. What the work is, for readers. A note for SubmissionAI goes in its AI preface once it is added."
              maxLength={10000}
              value={about}
              disabled={locked}
              onChange={(e) => setAbout(e.target.value)}
            />
          </Field>
        </VStack>
      ) : null}
      {at === "source" ? (
        <VStack spacing="lg">
          <Field label="Source" htmlFor="add-source">
            <Segmented id="add-source" aria-label="Source" className="self-start">
              {(
                [
                  ["file", "A file"],
                  ["link", "A link"],
                  ["none", "None yet"],
                ] as const
              ).map(([value, label]) => (
                <SegmentedItem
                  key={value}
                  as="button"
                  type="button"
                  selected={from === value}
                  disabled={locked}
                  onClick={() => setFrom(value)}
                >
                  {label}
                </SegmentedItem>
              ))}
            </Segmented>
            {from === "file" ? (
              <>
                <input
                  ref={picker}
                  hidden
                  type="file"
                  accept={FILE_TYPES}
                  aria-label="File"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
                <div>
                  <Button disabled={locked} onClick={() => picker.current?.click()}>
                    {file ? "Choose another file" : "Choose a file"}
                  </Button>
                </div>
                <Text font="caption" color="secondary">
                  {file
                    ? `${file.name}. Its text is read into the work once it is added.`
                    : "A PDF, text, Markdown or subtitle file has its text read into the work. A recording is kept as it is."}
                </Text>
              </>
            ) : from === "link" ? (
              <>
                <Input
                  aria-label="Address"
                  placeholder="https://"
                  type="url"
                  value={url}
                  disabled={locked}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    // A YouTube address is a recording: its kind follows, unless one was chosen.
                    const kind = linkKindFor(e.target.value);
                    if (kind && linkKind === "original") setLinkKind(kind);
                  }}
                />
                <Segmented aria-label="What it is" className="self-start">
                  {LINK_KINDS.map((k) => (
                    <SegmentedItem
                      key={k.value}
                      as="button"
                      type="button"
                      selected={linkKind === k.value}
                      disabled={locked}
                      onClick={() => setLinkKind(k.value)}
                    >
                      {k.label}
                    </SegmentedItem>
                  ))}
                </Segmented>
              </>
            ) : null}
          </Field>
        </VStack>
      ) : null}
      {at === "review" ? (
        <VStack spacing="lg">
          <Facts label="New work">
            <Fact name="Title">{title.trim()}</Fact>
            <Fact name="Kind">
              {LIBRARY_KINDS.find((k) => k.value === format)?.label ?? format}
            </Fact>
            <Fact name="Credit">{credit ? credit.name : "Not credited"}</Fact>
            <Fact name="Date">{date || "None"}</Fact>
            <Fact name="About">{about.trim() ? "Given" : "None"}</Fact>
            <Fact name="Source">
              {from === "file" ? (file?.name ?? "None") : from === "link" ? url.trim() : "None yet"}
            </Fact>
          </Facts>
          <Facts label="Publication">
            <Fact
              name="Listed"
              detail={listed ? "Readers find it once it is added." : "Only staff can find it."}
            >
              <Switch
                aria-label="Listed"
                checked={listed}
                disabled={locked}
                onChange={setListed}
                className="ms-auto"
              />
            </Fact>
            {/* Said here, since the sheet's switch is closed to a contributor and would otherwise
                seem to have been forgotten. */}
            <Fact name="Use in AI" detail="Off until an admin allows it, once its text is read.">
              Off
            </Fact>
          </Facts>
        </VStack>
      ) : null}
      {/* The work exists: what did not go through is said, with the ways on at the foot. */}
      {left ? <Failure why={`The work was added. ${left.problems.join(" ")}`} /> : null}
      {why ? <Failure why={why} /> : null}
      <PageSheetFooter>
        {step ? (
          <Text font="caption" color="secondary" aria-live="polite" className="me-auto">
            {step}
          </Text>
        ) : null}
        {left ? (
          <>
            <Button disabled={pending} onClick={() => router.push(left.href, { scroll: false })}>
              Open the work
            </Button>
            <Button variant="primary" disabled={pending} onClick={retry}>
              Try again
            </Button>
          </>
        ) : (
          <StepButtons
            steps={flow}
            ready={flow.ready}
            pending={pending}
            cancel={<ButtonLink href={cancelHref}>Cancel</ButtonLink>}
          >
            <Button variant="primary" disabled={!ready || pending} onClick={submit}>
              Add work
            </Button>
          </StepButtons>
        )}
      </PageSheetFooter>
    </VStack>
  );
}
