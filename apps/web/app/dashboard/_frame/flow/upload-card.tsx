"use client";

import { ArrowGlyph, Button, Card, cn, HStack, PlusGlyph, Text, VStack } from "@ws/ui";
import { useEffect, useRef, useState } from "react";

const carriesFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");

/**
 * Where a file comes in: a well to drop it on, its edge dashed as such a place is drawn, and a
 * button for choosing one. Files dragged anywhere over the page light the well, so it is found
 * before it is reached, and one let go beside it is not opened by the browser in the page's place.
 */
export function UploadCard({
  title,
  note,
  action,
  accept,
  busy,
  multiple = false,
  bring,
}: {
  title: string;
  /** What it takes, or, while it is busy, how far it has come. */
  note: string;
  action: string;
  accept: string;
  busy: boolean;
  multiple?: boolean;
  bring: (files: File[]) => void;
}) {
  const field = useRef<HTMLInputElement>(null);
  const well = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<"near" | "over" | null>(null);

  useEffect(() => {
    let gone: ReturnType<typeof setTimeout>;
    const move = (e: DragEvent) => {
      if (!carriesFiles(e)) return;
      e.preventDefault();
      const over = !!well.current?.contains(e.target as Node | null);
      if (e.dataTransfer) e.dataTransfer.dropEffect = over && !busy ? "copy" : "none";
      setDrag(busy ? null : over ? "over" : "near");
      // A drag that leaves the window, or is let go of outside it, says nothing reliable of it.
      clearTimeout(gone);
      gone = setTimeout(() => setDrag(null), 300);
    };
    const end = (e: DragEvent) => {
      if (carriesFiles(e)) e.preventDefault();
      clearTimeout(gone);
      setDrag(null);
    };
    window.addEventListener("dragover", move);
    window.addEventListener("drop", end);
    return () => {
      clearTimeout(gone);
      window.removeEventListener("dragover", move);
      window.removeEventListener("drop", end);
    };
  }, [busy]);

  function take(files: FileList | null) {
    if (!busy && files?.length) bring(Array.from(files).slice(0, multiple ? files.length : 1));
  }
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
        onDrop={(e) => take(e.dataTransfer.files)}
      >
        <HStack spacing="md" wrap>
          <ArrowGlyph aria-hidden className="drop-well-mark" />
          <VStack className="min-w-0 flex-1">
            <Text as="h2" font="heading">
              {drag === "over" ? "Drop to add" : title}
            </Text>
            <Text font="subhead" color="tertiary" aria-live="polite">
              {busy ? null : <span className="pointer-coarse:hidden">Drop here or choose. </span>}
              {note}
            </Text>
          </VStack>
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
