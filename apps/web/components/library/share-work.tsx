"use client";

import { Button, ShareGlyph, useToast } from "@ws/ui";
import { shareLink } from "../music/share-track";

/**
 * Share, in a work's row of buttons, as the app's toolbar shares a work: the system's share sheet
 * where there is one, else the work's address copied, said in a toast.
 */
export function ShareWork({ slug, title }: { slug: string; title: string }) {
  const { toast, show } = useToast();
  return (
    <>
      <Button
        onClick={() => {
          void shareLink(`${window.location.origin}/library/work/${slug}`, title).then(
            (said) => said && show(said),
          );
        }}
      >
        <ShareGlyph aria-hidden />
        Share
      </Button>
      {toast}
    </>
  );
}
