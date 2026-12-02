"use client";

import { Button, ClearButton, HStack, Sheet, Text, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { removeImage } from "../../../../lib/ai";
import { browserAuth } from "../../../../lib/auth/client";

/**
 * The remove badge a graphic's tile shows at its top trailing corner when hovered or focused (always
 * on a touch screen): the one clear control (`ClearButton`), which asks before it removes. The question is a bottom sheet, the system's own way to confirm a loss, naming what is
 * lost: the picture and its link. The removal is the ai service's, so it deletes the stored file and
 * the run together; the page then refreshes. A picture a page of the site shows is refused here,
 * since the page would lose it and the next drawing of its topic would take its freed name.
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
  /** A page of the site shows it (`content/`): the removal is refused, and says why. */
  onSite?: boolean;
  onRemoved?: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [removing, start] = useTransition();

  const remove = () => {
    if (onSite) {
      setError("The site shows this graphic on a page, so it stays. Change the page first.");
      return;
    }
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
      <ClearButton
        aria-label={`Remove ${label}`}
        onClick={() => setOpen(true)}
        className="hover-reveal absolute end-sm top-sm z-raised"
      />
      <Sheet
        open={open}
        onClose={() => (removing ? undefined : setOpen(false))}
        title="Remove this graphic?"
        note="Its picture and its link are deleted, and anything that uses the link loses it."
        anchor="bottom"
      >
        <VStack spacing="md" className="px-sheet-margin pb-sheet-margin">
          <Text font="subhead">{label}</Text>
          {error ? (
            <Text font="subhead" color="danger">
              {error}
            </Text>
          ) : null}
          <HStack>
            <Button destructive onClick={remove} disabled={removing}>
              {removing ? "Removing" : "Remove"}
            </Button>
            <Button onClick={() => setOpen(false)} disabled={removing}>
              Cancel
            </Button>
          </HStack>
        </VStack>
      </Sheet>
    </>
  );
}
