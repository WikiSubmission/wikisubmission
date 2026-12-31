"use client";

import type { Row } from "@ws/db";
import { Button, FieldDialog, Input, Segmented, SegmentedItem, TextArea } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { EditOnly } from "../../_frame/edit-access";
import { SectionAdd } from "../../_frame/section-add";
import { savePart } from "./actions/works";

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
