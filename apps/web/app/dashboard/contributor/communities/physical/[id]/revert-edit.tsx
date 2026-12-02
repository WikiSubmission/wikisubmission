"use client";

import { Button } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Failure } from "../../../../../../components/failure";
import { EditOnly } from "../../../../_frame/edit-access";

/**
 * Revert, for one edit in a community's changes: the edit goes back on a press, as an edit of its
 * own, and the sheet redraws on it. Where it cannot, the reason takes the button's place.
 */
export function RevertEdit({ revert }: { revert: () => Promise<string | null> }) {
  const router = useRouter();
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (why) return <Failure why={why} />;
  return (
    <EditOnly>
      <Button
        size="small"
        disabled={pending}
        onClick={() =>
          start(async () => {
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
