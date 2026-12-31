"use client";

import type { Row } from "@ws/db";
import { NO_WORDS } from "@ws/db/contract";
import {
  ArrowOutGlyph,
  Button,
  EllipsisGlyph,
  Fact,
  FieldDialog,
  GlyphButton,
  HStack,
  Input,
  Menu,
  Option,
  OptionList,
  Pill,
  Segmented,
  SegmentedItem,
  Text,
  ThinkingStar,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Failure } from "../../../../components/failure";
import { count, dayOf } from "../../../../lib/format";
import {
  fileHref,
  fileName,
  hostRequestedOn,
  linkHostable,
  linkKindFor,
} from "../../../../lib/library/files";
import { hostedKind, libraryAddress, libraryLinkLabel } from "../../../../lib/library/labels";
import { EditOnly, useEditAccess } from "../../_frame/edit-access";
import { SectionAdd } from "../../_frame/section-add";
import { addSource, hostLink, removeSource, replaceSource } from "./actions/sources";
import { requestHosting } from "./actions/works";
import { Field } from "./field";
import { extractText, FILE_TYPES, storeFile } from "./files";
import { readable } from "./naming";

export const LINK_KINDS = [
  { value: "original", label: "Page", name: "Original source" },
  { value: "pdf", label: "PDF", name: "PDF" },
  { value: "audio", label: "Audio", name: "Audio" },
  { value: "video", label: "Video", name: "Video" },
] as const;

/**
 * A file chosen from the device, kept, and added to the work as its own copy: the hidden input
 * the caller renders, and `choose` to open the picker from a press.
 */
function useFileSource(
  work: Row<"library_works">,
  start: (run: () => Promise<void>) => void,
  setWhy: (why: string) => void,
  /** The kept file the chosen one takes the place of, at its address. */
  replaces?: Row<"library_resources">,
) {
  const picker = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const upload = (file: File) =>
    start(async () => {
      setWhy("");
      const source = await storeFile(file);
      if (typeof source === "string") return setWhy(source);
      if (replaces) {
        const refused = await replaceSource(work.id, work.revision, replaces.id, source);
        if (refused) return setWhy(refused);
      } else {
        const added = await addSource(work.id, work.revision, source);
        if ("error" in added) return setWhy(added.error);
      }
      router.refresh();
    });
  return {
    choose: () => picker.current?.click(),
    input: (
      <input
        ref={picker}
        hidden
        type="file"
        accept={replaces?.media_type ?? FILE_TYPES}
        aria-label={replaces ? "Newer file" : "File to add"}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) upload(file);
        }}
      />
    ),
  };
}

/**
 * The Text group's own way to the text, where a file is kept and no text is: reads the file's
 * text into the work, as the source row's menu does, from where the text will stand.
 */
export function ReadText({
  work,
  resource,
}: {
  work: Row<"library_works">;
  resource: Row<"library_resources">;
}) {
  const router = useRouter();
  const [why, setWhy] = useState("");
  const [pending, start] = useTransition();
  return (
    <EditOnly>
      <Button
        disabled={pending}
        onClick={() =>
          start(async () => {
            setWhy("");
            const refused = await extractText(work.id, resource.id, work.revision);
            if (refused) setWhy(refused);
            // Nothing in the file has changed, and nor has the page.
            if (refused === NO_WORDS) return;
            router.refresh();
          })
        }
      >
        Read its text
      </Button>
      {/* A scan is how the file is, not something that went wrong. */}
      {why === NO_WORDS ? (
        <Text font="caption" role="status">
          {why}
        </Text>
      ) : why ? (
        <Failure why={why} />
      ) : null}
    </EditOnly>
  );
}

/**
 * Beneath the sources of a work with no copy of its own: that it has none, and the ways to host
 * one as small buttons: the linked file fetched and hosted where a link points at one, a recording
 * asked for where only a laptop can fetch it (YouTube), or a file from the device.
 */
export function HostFootnote({
  work,
  link,
  recording,
}: {
  work: Row<"library_works">;
  /** A link to a file that can be hosted, if the work has one. */
  link?: string | undefined;
  /** Whether the work links a recording on YouTube, which the dashboard cannot fetch. */
  recording?: boolean;
}) {
  const router = useRouter();
  const [why, setWhy] = useState("");
  const [pending, start] = useTransition();
  const file = useFileSource(work, start, setWhy);
  const requested = hostRequestedOn(work.meta);
  const run = (act: () => Promise<string | null>) =>
    start(async () => {
      setWhy("");
      const refused = await act();
      if (refused) setWhy(refused);
      router.refresh();
    });
  return (
    <VStack spacing="sm" alignment="leading">
      <Text font="caption">No copy hosted.</Text>
      <EditOnly>
        <HStack spacing="sm" wrap>
          {recording && !link ? (
            requested ? (
              <Pill size="small">{`Asked for ${dayOf(requested)}`}</Pill>
            ) : (
              <Button
                size="small"
                disabled={pending}
                onClick={() => run(() => requestHosting(work.id, work.revision))}
              >
                Host a copy
              </Button>
            )
          ) : link ? (
            <Button
              size="small"
              disabled={pending}
              onClick={() => run(() => hostLink(work.id, work.revision, link))}
            >
              Host a copy
            </Button>
          ) : null}
          <Button size="small" disabled={pending} onClick={file.choose}>
            Upload a file
          </Button>
        </HStack>
      </EditOnly>
      {file.input}
      {why ? <Failure why={why} /> : null}
    </VStack>
  );
}

/**
 * Add a source to a work, from a menu of two ways: a file, which is kept and its text read into
 * the work, or a link to where it lives, named above each of its fields. A button in an empty
 * group, the small one with the plus beneath the sources once it has some.
 */
export function AttachResource({
  work,
  glyph = false,
}: {
  work: Row<"library_works">;
  glyph?: boolean;
}) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [menu, setMenu] = useState(false);
  const [why, setWhy] = useState("");
  const [url, setUrl] = useState("");
  const [kind, setKind] = useState("original");
  const [label, setLabel] = useState("");
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const file = useFileSource(work, start, setWhy);
  const show = (e: { currentTarget: HTMLButtonElement }) => {
    setAnchor(e.currentTarget);
    setMenu(true);
  };
  return (
    <EditOnly>
      {glyph ? (
        <SectionAdd label="Add a source" disabled={pending} onClick={show} />
      ) : (
        <Button disabled={pending} onClick={show}>
          Add a source
        </Button>
      )}
      <Menu anchor={anchor} open={menu} onClose={() => setMenu(false)} aria-label="Add a source">
        <OptionList>
          <Option
            title="Upload a file"
            subtitle="Hosted here as the work's own copy: PDF, text, subtitles, audio or video"
            onClick={() => {
              // The picker opens before the menu closes, within the press: a browser refuses a
              // file picker asked for once the menu, and with it the press, is gone.
              file.choose();
              setMenu(false);
            }}
          />
          <Option
            title="Link to it"
            subtitle="A backup, where the work also lives on the web"
            onClick={() => {
              setMenu(false);
              setOpen(true);
              setWhy("");
            }}
          />
        </OptionList>
      </Menu>
      {file.input}
      <FieldDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Link a source"
        saveLabel="Add"
        busy={pending}
        error={why}
        canSave={/^https:\/\/\S+\.\S+/.test(url)}
        onSave={() =>
          start(async () => {
            const added = await addSource(work.id, work.revision, {
              kind,
              label:
                label.trim() || LINK_KINDS.find((k) => k.value === kind)?.name || "Original source",
              url: url.trim(),
            });
            if ("error" in added) return setWhy(added.error);
            setOpen(false);
            setUrl("");
            setLabel("");
            // A link to a file is hosted here at once; the link stays as its backup. A copy that
            // could not be made leaves the link, with the reason beneath the sources.
            if (linkHostable(url.trim())) {
              const refused = await hostLink(work.id, work.revision + 1, added.id);
              setWhy(refused ? `Linked, but no copy hosted: ${refused}` : "");
            }
            router.refresh();
          })
        }
      >
        <Field label="Address" htmlFor={`${work.id}-link-address`}>
          <Input
            id={`${work.id}-link-address`}
            data-autofocus
            placeholder="https://"
            type="url"
            value={url}
            disabled={pending}
            onChange={(e) => {
              setUrl(e.target.value);
              // A YouTube address is a recording: its kind follows, unless one was chosen.
              const k = linkKindFor(e.target.value);
              if (k && kind === "original") setKind(k);
            }}
          />
        </Field>
        <Field label="Kind">
          <Segmented aria-label="Kind" className="self-start">
            {LINK_KINDS.map((k) => (
              <SegmentedItem
                key={k.value}
                as="button"
                type="button"
                selected={kind === k.value}
                disabled={pending}
                onClick={() => setKind(k.value)}
              >
                {k.label}
              </SegmentedItem>
            ))}
          </Segmented>
        </Field>
        <Field label="Name" htmlFor={`${work.id}-link-name`}>
          <Input
            id={`${work.id}-link-name`}
            value={label}
            disabled={pending}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={500}
          />
        </Field>
      </FieldDialog>
      {why && !open ? <Failure why={why} /> : null}
    </EditOnly>
  );
}

/** How many megabytes a kept file is, for its row. */
const megabytes = (bytes: number) =>
  `${(bytes / 1048576).toLocaleString("en-US", { maximumFractionDigits: bytes > 100 * 1048576 ? 0 : 1 })} MB`;

/**
 * How a source reads in its row. A file hosted here is the work's own copy and leads: its name
 * is the file as it downloads (the work's title with the file's extension), its line says so and
 * gives its size. A link is a backup, named for its host, its line the address as a reader
 * would type it.
 */
function sourceRow(work: Row<"library_works">, resource: Row<"library_resources">) {
  if (resource.storage_path) {
    const size = resource.size_bytes ? `, ${megabytes(resource.size_bytes)}` : "";
    return {
      name: fileName(work.title, resource.label, resource.media_type, resource.storage_path),
      detail: `${hostedKind(resource.kind)} hosted here, the work's own copy${size}`,
    };
  }
  // A link to a file (a recording, a PDF) is a backup of the work; a link to a page is where it lives.
  const file = ["video", "audio", "pdf"].includes(resource.kind);
  return {
    name: libraryLinkLabel(resource),
    detail: `${file ? "Backup" : "Page"} at ${libraryAddress(resource.url)}`,
  };
}

/**
 * One source as a fact row that opens it in a new tab wherever it is pressed: its name, what it
 * is beneath it (or why its text could not be read), and the more glyph whose menu hosts a copy,
 * puts a newer file in a kept one's place, reads a kept file's text into the work (asked first where that replaces text) or takes the
 * source off (asked first), which stays its own target. A refusal is a toast.
 */
export function SourceFact({
  work,
  resource,
  editable,
  hosted = [],
  parts = 0,
}: {
  work: Row<"library_works">;
  resource: Row<"library_resources">;
  editable: boolean;
  /** The kinds of file the work already hosts, so a link whose kind is hosted offers no copy. */
  hosted?: ReadonlyArray<string>;
  /** How many parts of text the work has, which reading the file replaces. */
  parts?: number;
}) {
  // Read only where the viewer holds no grant for this part (`EditGate`).
  const editsHere = useEditAccess();
  const router = useRouter();
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [menu, setMenu] = useState(false);
  const [remove, setRemove] = useState(false);
  const [replace, setReplace] = useState(false);
  const [replaceWhy, setReplaceWhy] = useState<string | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const [removeWhy, setRemoveWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const newer = useFileSource(work, start, setWhy, resource);
  const { name, detail } = sourceRow(work, resource);
  // Read from the menu, a refusal is a toast; from the question, it stays in the dialog.
  const read = (asked: boolean) =>
    start(async () => {
      setWhy(null);
      setReplaceWhy(null);
      const refused = await extractText(work.id, resource.id, work.revision);
      if (asked && refused) return setReplaceWhy(refused);
      setWhy(refused);
      setReplace(false);
      router.refresh();
    });
  return (
    <Fact
      name={name}
      detail={
        // The file that could not be read is the row's own state, kept until it is read.
        resource.extraction_error ? (
          <Text as="span" font="caption" color="danger">
            {resource.extraction_error}
          </Text>
        ) : pending ? (
          <ThinkingStar label="Working on it" />
        ) : (
          detail
        )
      }
      as="a"
      href={resource.url || fileHref(resource, work.title)}
      target="_blank"
      rel="noreferrer"
      aria-label={`Open ${name}`}
      accessory={
        editable && editsHere ? (
          <>
            <Failure why={why} />
            {newer.input}
            <GlyphButton
              aria-label={`More for ${name}`}
              className="ms-xs"
              disabled={pending}
              onClick={(e) => {
                setAnchor(e.currentTarget);
                setMenu(true);
              }}
            >
              <EllipsisGlyph />
            </GlyphButton>
            <Menu
              anchor={anchor}
              open={menu}
              onClose={() => setMenu(false)}
              aria-label="Source actions"
            >
              <OptionList>
                {resource.url && linkHostable(resource.url) && !hosted.includes(resource.kind) ? (
                  <Option
                    title="Host a copy"
                    subtitle="The link stays as a backup"
                    onClick={() => {
                      setMenu(false);
                      start(async () => {
                        setWhy(null);
                        const refused = await hostLink(work.id, work.revision, resource.id);
                        setWhy(refused);
                        router.refresh();
                      });
                    }}
                  />
                ) : null}
                {resource.storage_path ? (
                  <Option
                    title="Replace the file"
                    subtitle="Links to it open the newer one"
                    onClick={() => {
                      // The picker opens within the press, before the menu closes (`AttachResource`).
                      newer.choose();
                      setMenu(false);
                    }}
                  />
                ) : null}
                {resource.storage_path && !work.domain_ref && readable(resource) ? (
                  <Option
                    title="Read its text into the work"
                    {...(parts ? { subtitle: "Replaces the text the work has" } : {})}
                    onClick={() => {
                      setMenu(false);
                      setReplaceWhy(null);
                      if (parts) setReplace(true);
                      else read(false);
                    }}
                  />
                ) : null}
                <Option
                  title="Remove source"
                  destructive
                  onClick={() => {
                    setMenu(false);
                    setRemoveWhy(null);
                    setRemove(true);
                  }}
                />
              </OptionList>
            </Menu>
            <FieldDialog
              open={remove}
              onClose={() => setRemove(false)}
              title="Remove source"
              note="The work keeps its text. A kept file stays in storage."
              saveLabel="Remove"
              destructive
              busy={pending}
              error={removeWhy}
              onSave={() =>
                start(async () => {
                  const refused = await removeSource(work.id, work.revision, resource.id);
                  setRemoveWhy(refused);
                  if (!refused) {
                    setRemove(false);
                    router.refresh();
                  }
                })
              }
            />
            <FieldDialog
              open={replace}
              onClose={() => setReplace(false)}
              title="Replace the text"
              note={
                parts === 1
                  ? "The work's one part of text is replaced by the file's."
                  : `The work's ${count(parts)} parts of text are replaced by the file's.`
              }
              saveLabel="Replace"
              destructive
              busy={pending}
              error={replaceWhy}
              onSave={() => read(true)}
            />
          </>
        ) : null
      }
    >
      <ArrowOutGlyph color="secondary" aria-hidden />
    </Fact>
  );
}
