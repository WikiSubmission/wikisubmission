"use client";

import {
  Button,
  CheckGlyph,
  CloseGlyph,
  CopyGlyph,
  FieldDialog,
  GlyphButton,
  Input,
  Pill,
  Table,
  Text,
  TileLink,
  VStack,
} from "@ws/ui";
import { useEffect, useState, useTransition } from "react";
import { Failure } from "../../../../../../components/failure";
import { tried } from "../../../../../../lib/dashboard/refusals";
import { EditOnly } from "../../../../_frame/edit-access";
import { setCommunity } from "../../actions/community";

/** An address as a row shows it: the host and the start of the path, never the whole query. */
function shortUrl(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname.length > 24 ? `${u.pathname.slice(0, 24)}…` : u.pathname;
    return `${u.host}${path}${u.search ? "…" : ""}`;
  } catch {
    return url.length > 48 ? `${url.slice(0, 48)}…` : url;
  }
}

/**
 * A record's picture, by its address: the tile as it will stand on the public page, the
 * address as a pill beneath holding its copy and remove glyphs, and with none the
 * cutout with Add an image, which asks for the address in the field dialog. A community's by
 * default; a vicinity's sheet passes its own `save` and `note`.
 */
export function CommunityImage({
  id,
  name,
  url,
  save: keep = (next) => setCommunity(id, "image_url", next),
  note = "A picture's address; it becomes the backdrop of the community's tile.",
}: {
  id: string;
  name: string;
  url: string;
  /** Saves the address, or "" to remove it; answers what went wrong, or null. */
  save?: (next: string) => Promise<string | null>;
  /** The line under the dialog's title. */
  note?: string;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(url);
  const [why, setWhy] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(t);
  }, [copied]);
  const copy = () => {
    navigator.clipboard
      .writeText(url)
      .then(() => setCopied(true))
      .catch(() => setWhy("Could not copy."));
  };
  const save = (next: string) =>
    start(async () => {
      const failed = await tried(keep(next.trim()));
      setWhy(failed);
      if (!failed) setOpen(false);
    });
  const add = (
    <EditOnly>
      <Button
        disabled={pending}
        onClick={() => {
          setDraft(url);
          setWhy(null);
          setOpen(true);
        }}
      >
        {url ? "Change the image" : "Add an image"}
      </Button>
    </EditOnly>
  );
  return (
    <VStack spacing="xs" alignment="leading">
      {url ? (
        <VStack width="status" className="w-full">
          <TileLink
            as="div"
            seed={`community-${id}`}
            backdrop={url}
            soften
            className="flex aspect-tile flex-col justify-end"
          >
            <Text as="span" font="heading">
              {name}
            </Text>
          </TileLink>
        </VStack>
      ) : null}
      {url ? (
        <Pill title={url} className="h-hit-sm max-w-full gap-xs pe-xs">
          <span className="truncate">{shortUrl(url)}</span>
          {/* Copying says so by the glyph alone: the check in the accent for a moment. */}
          <GlyphButton aria-label="Copy the address" className="size-hit-xs" onClick={copy}>
            {copied ? <CheckGlyph color="accent" /> : <CopyGlyph color="primary" />}
          </GlyphButton>
          <EditOnly>
            {" "}
            <GlyphButton
              aria-label="Remove the image"
              className="size-hit-xs"
              disabled={pending}
              onClick={() => save("")}
            >
              <CloseGlyph color="primary" />
            </GlyphButton>
          </EditOnly>
        </Pill>
      ) : (
        <Table
          label="Image"
          columns={[{ key: "url", header: "Address", size: "flex" }]}
          empty="No image yet"
          emptyAction={add}
        />
      )}
      {url ? add : null}
      {why && !open ? <Failure why={why} /> : null}
      <FieldDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Image"
        note={note}
        onSave={() => save(draft)}
        canSave={/^https:\/\/./.test(draft.trim()) && draft.trim() !== url}
        busy={pending}
        error={open ? why : null}
      >
        <Input
          aria-label="Image address"
          data-autofocus
          value={draft}
          placeholder="https://"
          disabled={pending}
          onChange={(e) => setDraft(e.target.value)}
        />
      </FieldDialog>
    </VStack>
  );
}
