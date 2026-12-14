"use client";

import { BrandGlyph, ButtonLink, cn, focusRing, Sheet, Text } from "@ws/ui";
import { useState } from "react";
import { READ_BOOK } from "../content/quran";
import { indexHref, plainState } from "../lib/reader/href";

export function AndroidButton() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <button
        type="button"
        className={cn(
          "press inline-flex h-hit aspect-3/1 shrink-0 cursor-pointer items-center justify-center gap-xs rounded-control border border-ink-2 bg-page hover-tint",
          focusRing,
        )}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <BrandGlyph brand="android" color="primary" className="size-hit-sm" />
        <span className="flex flex-col items-start">
          <Text as="span" font="lead" className="leading-none" color="primary">
            Android
          </Text>
          <Text as="span" font="badge" color="secondary">
            Coming soon
          </Text>
        </span>
      </button>
      <Sheet
        anchor="center"
        open={open}
        onClose={close}
        title="Coming soon to Android"
        footer={
          <ButtonLink
            size="large"
            variant="primary"
            className="w-full"
            href={indexHref(plainState)}
            onClick={close}
          >
            {READ_BOOK}
          </ButtonLink>
        }
      >
        <Text>
          We’re working on WikiSubmission for Android. In the meantime, you can read the Quran in
          your phone’s browser.
        </Text>
      </Sheet>
    </>
  );
}
