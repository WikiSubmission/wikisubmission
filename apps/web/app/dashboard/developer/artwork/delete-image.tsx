"use client";

import { FieldDialog, GlyphButton, TrashGlyph } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { removeImage } from "../../../../lib/ai";
import { browserAuth } from "../../../../lib/auth/client";

/**
 * The remove badge a graphic's tile shows at its top trailing corner when hovered or focused (always
 * on a touch screen): a trash glyph on the floating glass, which asks before it removes, naming
 * what is lost: the picture and its link. The removal is the ai service's, so it deletes the stored
 * file and the run together; the page then refreshes. A picture a page of the site shows has no
 * badge, since the page would lose it and the next drawing of its topic would take its freed name.
 *
 * It is the direct child of its tile, which is the `group` that reveals it, and a sibling of the
 * tile's own link or button, never inside it.
 */
export function DeleteImage({
  id,
  label,
  onSite = false,
  onRemoved,
}: {
  id: string;
  /** What the tile is, for the badge's name and the question. */
  label: string;
  /** A page of the site shows it (`content/`): it cannot be removed here. */
  onSite?: boolean;
  onRemoved?: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [removing, start] = useTransition();

  if (onSite) return null;

  const remove = () => {
    setError("");
    start(async () => {
      try {
        const { data } = await browserAuth().auth.getSession();
        const token = data.session?.access_token;
        if (!token) throw new Error("Sign in again to remove graphics.");
        await removeImage(id, token);
        setOpen(false);
        onRemoved?.();
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : "The graphic was not removed. Try again.");
      }
    });
  };

  return (
    <>
      <GlyphButton
        variant="glass"
        aria-label={`Remove ${label}`}
        onClick={() => {
          setError("");
          setOpen(true);
        }}
        className="hover-reveal absolute end-sm top-sm z-raised"
      >
        <TrashGlyph />
      </GlyphButton>
      <FieldDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Remove picture"
        note={`${label}. The picture and its link are deleted, and anything that uses the link loses it.`}
        onSave={remove}
        destructive
        busy={removing}
        error={error || undefined}
        saveLabel="Remove"
      />
    </>
  );
}
