"use client";

import { Button, FieldDialog } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toolById } from "../../../../../lib/dashboard/tools";
import { LiveSwitch } from "../../../_frame/live-switch";
import { forgetDevice, setDevice } from "../actions";

/**
 * Whether the device is sent to, which an admin turns: off cancels what waits for it. Its owner
 * may turn it on again from their own account.
 */
export function DeviceSwitch({
  id,
  value,
  editable,
}: {
  id: string;
  value: boolean;
  editable: boolean;
}) {
  const router = useRouter();
  return (
    <LiveSwitch
      label="On"
      value={value}
      editable={editable}
      save={async (next) => {
        const failed = await setDevice(id, next);
        if (!failed) router.refresh();
        return failed;
      }}
    />
  );
}

/**
 * Remove, for an admin: asked first, since the device's history goes with it. The device comes
 * back if it registers again, so this is for one that should not be sent to now.
 */
export function ForgetDevice({ id, label }: { id: string; label: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <Button destructive className="self-start" onClick={() => setAsking(true)}>
        Remove device
      </Button>
      <FieldDialog
        open={asking}
        onClose={() => setAsking(false)}
        title={`Remove ${label}?`}
        note="What was planned and sent for it goes too. It returns if it turns notifications on again."
        destructive
        saveLabel="Remove"
        busy={pending}
        error={why}
        onSave={() =>
          start(async () => {
            const failed = await forgetDevice(id).catch(() => "Not removed.");
            setWhy(failed);
            if (failed) return;
            setAsking(false);
            router.push(toolById("notification-devices").href, { scroll: false });
          })
        }
      />
    </>
  );
}
