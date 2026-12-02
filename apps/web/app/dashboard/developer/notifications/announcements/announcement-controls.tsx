"use client";

import { Button, FieldDialog } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { withdrawAnnouncement } from "../actions";

/** Withdraw, for an admin: asked first; what has not gone is cancelled. */
export function WithdrawAnnouncement({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <Button size="small" destructive className="ms-auto" onClick={() => setAsking(true)}>
        Withdraw
      </Button>
      <FieldDialog
        open={asking}
        onClose={() => setAsking(false)}
        title={`Withdraw ${title}?`}
        note="Devices that have not taken it yet will not, nor will members not yet emailed. Those that have keep it."
        destructive
        saveLabel="Withdraw"
        busy={pending}
        error={why}
        onSave={() =>
          start(async () => {
            const failed = await withdrawAnnouncement(id).catch(() => "Not withdrawn.");
            setWhy(failed);
            if (failed) return;
            setAsking(false);
            router.refresh();
          })
        }
      />
    </>
  );
}
