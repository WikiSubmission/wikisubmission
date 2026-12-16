"use client";

import {
  Button,
  CopyGlyph,
  EditGlyph,
  EmptyState,
  Fact,
  Facts,
  FieldDialog,
  GlyphButton,
  HStack,
  Input,
  Text,
  TileLink,
  useToast,
  VStack,
} from "@ws/ui";
import { useState, useTransition } from "react";
import { Failure } from "../../../../../../components/failure";
import { RESULT_MENU } from "../../../../../../content/search";
import { tried } from "../../../../../../lib/dashboard/refusals";
import { EditOnly, useEditAccess } from "../../../../_frame/edit-access";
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
 * A record's picture, by its address: the tile as it will stand on the public page, then the
 * address as a fact with its copy and edit glyphs, and Remove, which asks first; with none, the
 * cutout with Add a picture, which asks for the address in the field dialog. A community's by
 * default; a vicinity's sheet passes its own `save`.
 */
export function CommunityImage({
  id,
  name,
  url,
  save: keep = (next) => setCommunity(id, "image_url", next),
}: {
  id: string;
  name: string;
  url: string;
  /** Saves the address, or "" to remove it; answers what went wrong, or null. */
  save?: (next: string) => Promise<string | null>;
}) {
  const editable = useEditAccess();
  const { toast, show } = useToast();
  const [open, setOpen] = useState<"edit" | "remove" | null>(null);
  const [draft, setDraft] = useState(url);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const copy = () => {
    navigator.clipboard
      .writeText(url)
      .then(() => show(RESULT_MENU.copied))
      .catch(() => show(RESULT_MENU.notCopied, "danger"));
  };
  const save = (next: string) =>
    start(async () => {
      const failed = await tried(keep(next.trim()));
      setWhy(failed);
      if (!failed) setOpen(null);
    });
  const edit = () => {
    setDraft(url);
    setWhy(null);
    setOpen("edit");
  };
  return (
    <VStack spacing="sm" alignment="leading" className="w-full">
      {toast}
      {url ? (
        <>
          <VStack width="status" className="w-full">
            <TileLink
              as="div"
              seed={`community-${id}`}
              backdrop={url}
              soften
              className="flex aspect-gallery flex-col justify-end"
            >
              <Text as="span" font="heading">
                {name}
              </Text>
            </TileLink>
          </VStack>
          <Facts label="Picture">
            <Fact name="Address">
              <span className="min-w-0 break-all" title={url}>
                {shortUrl(url)}
              </span>
              <HStack spacing="xs" className="ms-auto">
                <GlyphButton aria-label="Copy the address" onClick={copy}>
                  <CopyGlyph />
                </GlyphButton>
                {editable ? (
                  <GlyphButton aria-label="Change picture" disabled={pending} onClick={edit}>
                    <EditGlyph />
                  </GlyphButton>
                ) : null}
              </HStack>
            </Fact>
          </Facts>
          <EditOnly>
            <Button
              destructive
              disabled={pending}
              onClick={() => {
                setWhy(null);
                setOpen("remove");
              }}
            >
              Remove
            </Button>
          </EditOnly>
        </>
      ) : (
        <EmptyState
          action={
            <EditOnly>
              <Button disabled={pending} onClick={edit}>
                Add a picture
              </Button>
            </EditOnly>
          }
        >
          No picture yet.
        </EmptyState>
      )}
      {why && !open ? <Failure why={why} /> : null}
      <FieldDialog
        open={open === "edit"}
        onClose={() => setOpen(null)}
        title="Picture"
        onSave={() => save(draft)}
        canSave={/^https:\/\/./.test(draft.trim()) && draft.trim() !== url}
        busy={pending}
        error={open === "edit" ? why : null}
      >
        <Input
          aria-label="Picture address"
          data-autofocus
          value={draft}
          placeholder="https://"
          disabled={pending}
          onChange={(e) => setDraft(e.target.value)}
        />
      </FieldDialog>
      <FieldDialog
        open={open === "remove"}
        onClose={() => setOpen(null)}
        title="Remove picture"
        destructive
        saveLabel="Remove"
        onSave={() => save("")}
        busy={pending}
        error={open === "remove" ? why : null}
      />
    </VStack>
  );
}
