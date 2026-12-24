"use client";

import { Button, ShareGlyph, useToast } from "@ws/ui";
import { shareLink } from "./music/share-track";

/**
 * Share, for a page that is one thing (a work, an artist, a genre), as the app's toolbar shares it:
 * the system's share sheet where there is one, else the page's address copied, said in a toast.
 */
export function SharePage({
  path,
  title,
  variant,
  size,
  brief = false,
}: {
  path: string;
  title: string;
  /** `glass` over a page's head; without it, the plain button a row of actions takes. */
  variant?: "glass";
  /** `large` beside a page's own large actions. */
  size?: "large";
  /** Its glyph alone on a phone, where two other large actions leave no room for the word. */
  brief?: boolean;
}) {
  const { toast, show } = useToast();
  return (
    <>
      <Button
        {...(variant ? { variant } : {})}
        {...(size ? { size } : {})}
        onClick={() => {
          void shareLink(`${window.location.origin}${path}`, title).then(
            (said) => said && show(said),
          );
        }}
      >
        <ShareGlyph aria-hidden />
        <span className={brief ? "max-md:sr-only" : undefined}>Share</span>
      </Button>
      {toast}
    </>
  );
}
