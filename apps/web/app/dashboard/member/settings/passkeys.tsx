"use client";

import {
  Button,
  CloseGlyph,
  FieldDialog,
  GlyphButton,
  Table,
  TableRow,
  ThinkingStar,
  VStack,
} from "@ws/ui";
import { useCallback, useEffect, useState } from "react";
import { Failure } from "../../../../components/failure";
import { browserAuth } from "../../../../lib/auth/client";
import { When } from "../../_frame/local-time";

interface Passkey {
  id: string;
  friendly_name?: string | undefined;
  created_at: string;
  last_used_at?: string | undefined;
}

/**
 * What a failed registration says, or nothing: backing out of the browser's prompt is no failure
 * worth a sentence, and a device that already holds one is told so.
 */
function explain(error: { name: string; code?: string | undefined }): string | null {
  if (error.name === "NotAllowedError" || error.code === "ERROR_CEREMONY_ABORTED") return null;
  if (error.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED")
    return "This device already holds a passkey for the account.";
  return "The passkey was not added.";
}

/** Whether this browser can make and use passkeys at all. */
const supported = () => typeof window !== "undefined" && "PublicKeyCredential" in window;

/**
 * The passkeys that open this account, as the house table: each with its name, when it was
 * added and last used, and a remove glyph, which asks first in the centered card, since a
 * removed passkey cannot come back. Add a passkey runs the browser's own ceremony and the
 * row appears; with none yet, the cutout where the rows would be holds the sentence and the
 * button, and once there are rows the button stands as a pill close beneath the table. A browser that cannot make passkeys says so and offers nothing. The list is Auth's
 * own, read as the signed-in person, so nothing of it is stored by the site.
 */
export function Passkeys() {
  const [keys, setKeys] = useState<Passkey[] | null>(null);
  const [can, setCan] = useState(false);
  const [busy, setBusy] = useState(false);
  // The passkey the remove glyph was pressed on, asked about before it goes.
  const [removing, setRemoving] = useState<Passkey | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await browserAuth().auth.passkey.list();
    if (error) {
      setWhy("Could not read the passkeys.");
      setKeys([]);
    } else setKeys(data ?? []);
  }, []);
  useEffect(() => {
    setCan(supported());
    void load();
  }, [load]);
  const add = async () => {
    setBusy(true);
    setWhy(null);
    const { error } = await browserAuth().auth.registerPasskey();
    if (error) setWhy(explain(error));
    await load();
    setBusy(false);
  };
  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    setWhy(null);
    const { error } = await browserAuth().auth.passkey.delete({ passkeyId: removing.id });
    if (error) setWhy("The passkey was not removed.");
    await load();
    setBusy(false);
    setRemoving(null);
  };
  const cta = can ? (
    <Button onClick={add} disabled={busy || keys === null}>
      Add a passkey
    </Button>
  ) : null;
  return (
    <VStack spacing="xs" alignment="leading">
      <Table
        label="Passkeys"
        columns={[
          { key: "name", header: "Passkey" },
          // Dates are short and fixed, so each column is as wide as its widest, never cut.
          { key: "added", header: "Added", kind: "mono", wide: true },
          { key: "used", header: "Last used", kind: "mono", wide: true },
          { key: "remove", header: "", kind: "control", alignment: "trailing" },
        ]}
        className="w-full"
        empty={
          keys === null ? (
            <ThinkingStar />
          ) : can ? (
            "No passkeys yet"
          ) : (
            "This browser cannot make passkeys."
          )
        }
        emptyAction={keys !== null && can ? cta : null}
      >
        {(keys ?? []).map((k) => (
          <TableRow
            key={k.id}
            cells={{
              name: k.friendly_name || "Passkey",
              added: <When iso={k.created_at} date />,
              used: <When iso={k.last_used_at} />,
              remove: (
                <GlyphButton
                  aria-label={`Remove ${k.friendly_name || "passkey"}`}
                  disabled={busy}
                  onClick={() => setRemoving(k)}
                >
                  <CloseGlyph />
                </GlyphButton>
              ),
            }}
          />
        ))}
      </Table>
      {keys?.length ? cta : null}
      {why ? <Failure why={why} /> : null}
      <FieldDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title="Remove passkey"
        note={`${removing?.friendly_name || "This passkey"} will no longer open this account.`}
        onSave={remove}
        destructive
        busy={busy}
        saveLabel="Remove"
      />
    </VStack>
  );
}
