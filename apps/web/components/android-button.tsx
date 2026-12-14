"use client";

import { ButtonLink, Sheet, Text } from "@ws/ui";
import { useState } from "react";
import { READ_BOOK } from "../content/quran";
import { indexHref, plainState } from "../lib/reader/href";
import { PlatformBadgeFace, platformBadge } from "./platform-badge";

export function AndroidButton() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <button
        type="button"
        className={platformBadge}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <PlatformBadgeFace brand="android" name="Android" note="Coming soon" />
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
