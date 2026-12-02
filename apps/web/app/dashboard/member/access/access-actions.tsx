"use client";

import { Button, FieldDialog } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Failure } from "../../../../components/failure";
import { NOT_SAVED } from "../../../../content/errors";
import { stopEditing, withdrawRequest } from "../../_frame/contribution-actions";

/**
 * Giving up a grant, asked first in the centered card: it comes back only by asking again.
 */
export function StopEditing({
  concern,
  scope,
  title,
}: {
  concern: string;
  scope: string;
  title: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <Button size="small" destructive onClick={() => setOpen(true)}>
        Stop editing
      </Button>
      <FieldDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Stop editing"
        note={`You will no longer edit ${title}. To edit it again, ask.`}
        destructive
        busy={pending}
        error={why}
        saveLabel="Stop editing"
        onSave={() =>
          start(async () => {
            const failed = await stopEditing(concern, scope).catch(() => NOT_SAVED);
            setWhy(failed);
            if (!failed) {
              setOpen(false);
              router.refresh();
            }
          })
        }
      />
    </>
  );
}

/** Taking an open request back, at once: asking again is as easy. */
export function Withdraw({ id }: { id: string }) {
  const router = useRouter();
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      {why ? <Failure why={why} /> : null}
      <Button
        size="small"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const failed = await withdrawRequest(id).catch(() => NOT_SAVED);
            setWhy(failed);
            if (!failed) router.refresh();
          })
        }
      >
        Withdraw
      </Button>
    </>
  );
}
