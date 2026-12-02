"use client";

import type { Row } from "@ws/db";
import {
  ArrowOutGlyph,
  Button,
  EditGlyph,
  Fact,
  FieldDialog,
  GlyphButton,
  Input,
  Menu,
  Option,
  OptionList,
  PlusGlyph,
  Segmented,
  SegmentedItem,
  Text,
  TextButton,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Failure } from "../../../../components/failure";
import { dayOf } from "../../../../lib/format";
import {
  fileHref,
  fileName,
  hostRequestedOn,
  linkHostable,
  linkKindFor,
} from "../../../../lib/library/files";
import { libraryAddress, libraryLinkLabel } from "../../../../lib/library/labels";
import { EditOnly, useEditAccess } from "../../_frame/edit-access";
import { addSource, hostLink, removeSource } from "./actions/sources";
import { requestHosting } from "./actions/works";
import { extractText, FILE_TYPES, storeFile } from "./files";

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
) {
  const picker = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const upload = (file: File) =>
    start(async () => {
      setWhy("");
      const source = await storeFile(file);
      if (typeof source === "string") return setWhy(source);
      const added = await addSource(work.id, work.revision, source);
      if ("error" in added) return setWhy(added.error);
      router.refresh();
    });
  return {
    choose: () => picker.current?.click(),
    input: (
      <input
        ref={picker}
        hidden
        type="file"
        accept={FILE_TYPES}
        aria-label="File to add"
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
        variant="primary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setWhy("");
            const refused = await extractText(work.id, resource.id, work.revision);
            if (refused) setWhy(refused);
            router.refresh();
          })
        }
      >
        {pending ? "Reading the file" : "Read its text"}
      </Button>
      {why ? <Failure why={why} /> : null}
    </EditOnly>
  );
}

/**
 * Beneath the sources of a work with no copy of its own: that it has none, and the way to keep
 * one, the linked file fetched and hosted where a link points at one, or a file from the device.
 */
export function HostFootnote({
  work,
  link,
  recording,
}: {
  work: Row<"library_works">;
  /** A link to a file that can be hosted, if the work has one. */
  link?: string | undefined;
  /** Whether the work links a recording on YouTube, which only the media run can fetch. */
  recording?: boolean;
}) {
  const router = useRouter();
  const [why, setWhy] = useState("");
  const [pending, start] = useTransition();
  const file = useFileSource(work, start, setWhy);
  const requested = hostRequestedOn(work.meta);
  return (
    <>
      <Text font="caption">
        {pending ? "Keeping a copy. " : "No copy is hosted here. "}
        {pending ? null : recording && !link ? (
          // The dashboard cannot fetch from YouTube; the media run on a laptop can, and it takes
          // the recordings asked for first.
          requested ? (
            <>Hosting was asked for on {dayOf(requested)}. The next media run takes it first.</>
          ) : (
            <>
              <TextButton
                font="caption"
                onClick={() =>
                  start(async () => {
                    setWhy("");
                    const refused = await requestHosting(work.id, work.revision);
                    if (refused) setWhy(refused);
                    router.refresh();
                  })
                }
              >
                Ask for it to be hosted
              </TextButton>
              {", which the next media run does first."}
            </>
          )
        ) : link ? (
          <>
            <TextButton
              font="caption"
              onClick={() =>
                start(async () => {
                  setWhy("");
                  const refused = await hostLink(work.id, work.revision, link);
                  if (refused) setWhy(refused);
                  router.refresh();
                })
              }
            >
              Host the linked file
            </TextButton>
            {" or "}
            <TextButton font="caption" onClick={file.choose}>
              upload one
            </TextButton>
          </>
        ) : (
          <TextButton font="caption" onClick={file.choose}>
            Upload a file
          </TextButton>
        )}
      </Text>
      {file.input}
      {why ? <Failure why={why} /> : null}
    </>
  );
}

/**
 * Add a source to a work, from a menu of two ways: a file, which is kept and its text read into
 * the work, or a link to where it lives. A pill in an empty group, a plus at the heading once it
 * has some.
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
        <GlyphButton aria-label="Add a source" disabled={pending} onClick={show}>
          <PlusGlyph />
        </GlyphButton>
      ) : (
        <Button disabled={pending} onClick={show}>
          {pending ? "Adding" : "Add a source"}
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
              setWhy(refused ? `Linked, but not hosted here: ${refused}` : "");
            }
            router.refresh();
          })
        }
      >
        <Input
          aria-label="Address"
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
        <Segmented aria-label="What it is" className="self-start">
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
        <Input
          aria-label="Name"
          placeholder="Name (optional)"
          value={label}
          disabled={pending}
          onChange={(e) => setLabel(e.target.value)}
          maxLength={500}
        />
      </FieldDialog>
      {why && !open ? <Failure why={why} /> : null}
    </EditOnly>
  );
}

const KEPT: Record<string, string> = {
  pdf: "PDF",
  video: "Video",
  audio: "Audio",
  transcript: "Transcript",
  text: "Text",
};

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
      detail: `${KEPT[resource.kind] ?? "File"} hosted here, the work's own copy${size}`,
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
 * is beneath it, and a glyph whose menu reads a kept file's text into the work or takes the
 * source off, which stays its own target.
 */
export function SourceFact({
  work,
  resource,
  editable,
  hosted = [],
}: {
  work: Row<"library_works">;
  resource: Row<"library_resources">;
  editable: boolean;
  /** The kinds of file the work already hosts, so a link whose kind is hosted offers no copy. */
  hosted?: ReadonlyArray<string>;
}) {
  // Read only where the viewer holds no grant for this part (`EditGate`).
  const editsHere = useEditAccess();
  const router = useRouter();
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [menu, setMenu] = useState(false);
  const [remove, setRemove] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const { name, detail } = sourceRow(work, resource);
  const failed = why ?? resource.extraction_error;
  return (
    <Fact
      name={name}
      detail={
        failed ? (
          <Text as="span" font="caption" color="danger">
            {failed}
          </Text>
        ) : pending ? (
          "Working on it"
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
            <GlyphButton
              aria-label={`Change ${name}`}
              className="ms-xs"
              disabled={pending}
              onClick={(e) => {
                setAnchor(e.currentTarget);
                setMenu(true);
              }}
            >
              <EditGlyph />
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
                    title="Host a copy here"
                    subtitle="Fetches the file and keeps it; the link stays as a backup"
                    onClick={() => {
                      setMenu(false);
                      start(async () => {
                        const refused = await hostLink(work.id, work.revision, resource.id);
                        setWhy(refused);
                        router.refresh();
                      });
                    }}
                  />
                ) : null}
                {resource.storage_path && !work.domain_ref ? (
                  <Option
                    title="Read its text into the work"
                    subtitle="Replaces the text the work has"
                    onClick={() => {
                      setMenu(false);
                      start(async () => {
                        const refused = await extractText(work.id, resource.id, work.revision);
                        setWhy(refused);
                        router.refresh();
                      });
                    }}
                  />
                ) : null}
                <Option
                  title="Remove source"
                  onClick={() => {
                    setMenu(false);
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
              error={why}
              onSave={() =>
                start(async () => {
                  const refused = await removeSource(work.id, work.revision, resource.id);
                  setWhy(refused);
                  if (!refused) {
                    setRemove(false);
                    router.refresh();
                  }
                })
              }
            />
          </>
        ) : null
      }
    >
      <ArrowOutGlyph color="secondary" aria-hidden />
    </Fact>
  );
}
