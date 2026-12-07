"use client";

import { Button } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Failure } from "../../../../../../components/failure";
import { EditOnly } from "../../../../_frame/edit-access";

/**
 * Revert, for one edit in a community's changes: the edit goes back on a press, as an edit of its
 * own, and the sheet redraws on it. Where it cannot, the reason is said as a toast and the button
 * stays.
 */
export function RevertEdit({ revert }: { revert: () => Promise<string | null> }) {
  const router = useRouter();
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <EditOnly>
      {why ? <Failure why={why} /> : null}
      <Button
        size="small"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setWhy(null);
            const error = await revert().catch(() => "Not reverted.");
            if (error) setWhy(error);
            else router.refresh();
          })
        }
      >
        Revert
      </Button>
    </EditOnly>
  );
}
