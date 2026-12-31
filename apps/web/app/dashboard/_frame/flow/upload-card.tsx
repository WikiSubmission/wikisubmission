"use client";

import { ArrowGlyph, Button, Card, cn, HStack, PlusGlyph, Text } from "@ws/ui";
import { type ReactNode, type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";

const carriesFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");

/** Every file in what was dropped, those inside folders too. */
async function droppedFiles(items: DataTransferItemList): Promise<File[]> {
  const entries = [...items].flatMap((i) => i.webkitGetAsEntry() ?? []);
  const inside = async (entry: FileSystemEntry): Promise<File[]> => {
    if (entry.isFile)
      return [await new Promise<File>((ok, no) => (entry as FileSystemFileEntry).file(ok, no))];
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    const held: FileSystemEntry[] = [];
    // A folder is read a batch at a time until a batch is empty.
    for (;;) {
      const more = await new Promise<FileSystemEntry[]>((ok, no) => reader.readEntries(ok, no));
      if (!more.length) return (await Promise.all(held.map(inside))).flat();
      held.push(...more);
    }
  };
  return (await Promise.all(entries.map(inside))).flat();
}

/** Opens the card's chooser from elsewhere on the page: a section's own Add. */
export interface UploadHandle {
  choose: () => void;
}

/**
 * Where a file comes in: a well to drop it on, its edge dashed as such a place is drawn, and a
 * button for choosing one. Files dragged anywhere over the page light the well, so it is found
 * before it is reached, and one let go beside it is not opened by the browser in the page's place.
 */
export function UploadCard({
  ref,
  title,
  note,
  action,
  also,
  accept,
  busy,
  multiple = false,
  folders = false,
  bring,
}: {
  ref?: Ref<UploadHandle>;
  title: string;
  /** What it takes, or, while it is busy, how far it has come. */
  note: string;
  action: string;
  /** Another way in, before the button: a link in a file's place. */
  also?: ReactNode;
  accept: string;
  busy: boolean;
  multiple?: boolean;
  /** Whole folders are taken too: dropped, or chosen by a button of their own. */
  folders?: boolean;
  bring: (files: File[]) => void;
}) {
  const field = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  const well = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<"near" | "over" | null>(null);

  useEffect(() => {
    let gone: ReturnType<typeof setTimeout>;
    const clear = () => setDrag(null);
    const move = (e: DragEvent) => {
      if (!carriesFiles(e)) return;
      e.preventDefault();
      const over = !!well.current?.contains(e.target as Node | null);
      if (e.dataTransfer) e.dataTransfer.dropEffect = over && !busy ? "copy" : "none";
      setDrag(busy ? null : over ? "over" : "near");
      // A drag that leaves the window, or is let go of outside it, says nothing reliable of it.
      clearTimeout(gone);
      gone = setTimeout(clear, 300);
    };
    const end = (e: DragEvent) => {
      if (carriesFiles(e)) e.preventDefault();
      clearTimeout(gone);
      clear();
    };
    window.addEventListener("dragover", move);
    window.addEventListener("drop", end);
    return () => {
      clearTimeout(gone);
      window.removeEventListener("dragover", move);
      window.removeEventListener("drop", end);
    };
  }, [busy]);

  function take(files: ArrayLike<File> | null) {
    if (busy || !files?.length) return;
    const taken = Array.from(files).slice(0, multiple ? files.length : 1);
    // Asked for from further down the page, how far it has come is still seen.
    well.current?.scrollIntoView({ block: "nearest" });
    bring(taken);
  }
  useImperativeHandle(ref, () => ({
    choose: () => {
      if (!busy) field.current?.click();
    },
  }));
  return (
    <Card className="rounded-sheet p-sm">
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the button inside is the same way in for a keyboard */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: as above */}
      <div
        ref={well}
        className="drop-well"
        data-drag={drag ?? undefined}
        data-busy={busy || undefined}
        onClick={(e) => {
          if (!busy && !(e.target as Element).closest("button, input")) field.current?.click();
        }}
        onDrop={(e) => {
          if (!folders) return take(e.dataTransfer.files);
          // What was let go of is only there to read before this returns.
          const all = droppedFiles(e.dataTransfer.items);
          void all.then(take, () => take(null));
        }}
      >
        <HStack spacing="md" wrap>
          <ArrowGlyph aria-hidden className="drop-well-mark" />
          <div className="flex min-w-0 flex-1 basis-56 flex-col">
            <Text as="h2" font="heading">
              {drag === "over" ? "Drop to add" : title}
            </Text>
            <Text font="subhead" color="tertiary" aria-live="polite">
              {busy ? null : <span className="pointer-coarse:hidden">Drop here or choose. </span>}
              {note}
            </Text>
          </div>
          {also}
          {folders ? (
            <Button size="large" disabled={busy} onClick={() => folder.current?.click()}>
              Add a folder
            </Button>
          ) : null}
          <Button
            size="large"
            variant="primary"
            disabled={busy}
            className={cn(drag && "pointer-events-none")}
            onClick={() => field.current?.click()}
          >
            <PlusGlyph aria-hidden />
            {busy ? "Adding" : action}
          </Button>
        </HStack>
        {folders ? (
          <input
            ref={folder}
            type="file"
            hidden
            multiple
            {...{ webkitdirectory: "" }}
            onChange={(e) => {
              take(e.target.files);
              e.target.value = "";
            }}
          />
        ) : null}
        <input
          ref={field}
          type="file"
          hidden
          accept={accept}
          multiple={multiple}
          onChange={(e) => {
            take(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
    </Card>
  );
}
