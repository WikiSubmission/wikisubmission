"use client";

import { Button, FieldDialog, Text } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { SuggestField } from "../../../components/suggest-field";
import type { Suggested } from "../../../lib/suggested";
import { useEditAccess } from "./edit-access";

/**
 * Add a record, or link one that exists: one pill, one dialog on a suggesting field over the
 * records in hand, and past them, where there is a `suggest`, the server's matches (an address
 * from Google). A record in hand chosen is linked and the page redrawn; anything else makes a
 * new record and opens its page. The button says which as the field changes.
 */
function AddOrLinkControl({
  label,
  field,
  choices,
  suggest,
  placeholder,
  add,
  link,
  chosen,
}: {
  /** The pill's words: "Add a contact". */
  label: string;
  /** The dialog's title: "Name". */
  field: string;
  /** The records that exist and are not yet here, by name. */
  choices: Suggested[];
  /** More matches for what is typed, from the server (an address from Google), after the ones in hand. */
  suggest?: (query: string) => Promise<Suggested[]>;
  placeholder?: string;
  /** The new record: the field's value (a suggestion's, or the words) and the words shown. */
  add: (value: string, shown: string) => Promise<{ href: string } | { error: string }>;
  link: (value: string) => Promise<string | null>;
  /**
   * A new record only from a suggestion the server gave (an address Google resolves), never from
   * words typed: Add waits for this to hold of the value, and `hint` says so meanwhile.
   */
  chosen?: { accepts: (value: string) => boolean; hint: string } | undefined;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState({ value: "", shown: "" });
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const linking = choices.some((c) => c.value === picked.value);
  const typedOnly = Boolean(chosen) && !linking && !chosen?.accepts(picked.value);
  return (
    <>
      <Button
        onClick={() => {
          setPicked({ value: "", shown: "" });
          setWhy(null);
          setOpen(true);
        }}
      >
        {label}
      </Button>
      <FieldDialog
        open={open}
        onClose={() => setOpen(false)}
        title={field}
        canSave={picked.shown.trim().length > 0 && !typedOnly}
        busy={pending}
        error={why}
        saveLabel={linking ? "Link" : "Add"}
        onSave={() =>
          start(async () => {
            if (linking) {
              const failed = await link(picked.value).catch(() => "Not linked.");
              setWhy(failed);
              if (!failed) {
                setOpen(false);
                router.refresh();
              }
              return;
            }
            const result = await add(picked.value, picked.shown).catch(() => ({
              error: "Not added.",
            }));
            if ("error" in result) setWhy(result.error);
            else {
              setOpen(false);
              router.push(result.href, { scroll: false });
            }
          })
        }
      >
        <SuggestField
          label={field}
          value={picked.value}
          shown={picked.shown}
          placeholder={placeholder ?? "A name; a match to link appears beneath"}
          disabled={pending}
          suggest={async (q) => {
            const own = choices
              .filter((c) => c.label.toLowerCase().includes(q.toLowerCase()))
              .slice(0, 5);
            const more = suggest ? await suggest(q).catch(() => []) : [];
            return [...own, ...more.filter((m) => !own.some((o) => o.value === m.value))].slice(
              0,
              8,
            );
          }}
          onChange={setPicked}
        />
        {typedOnly && picked.shown.trim().length > 2 ? (
          <Text font="caption" color="secondary">
            {chosen?.hint}
          </Text>
        ) : null}
      </FieldDialog>
    </>
  );
}

/** Shown only where the viewer may edit this part (`EditGate`). */
export function AddOrLink(props: Parameters<typeof AddOrLinkControl>[0]) {
  return useEditAccess() ? <AddOrLinkControl {...props} /> : null;
}
