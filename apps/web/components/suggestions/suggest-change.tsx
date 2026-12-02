"use client";

import { Button, ButtonLink, CheckSeal, FieldDialog, TextArea } from "@ws/ui";
import { useEffect, useRef, useState, useTransition } from "react";
import { SUGGESTION, SUGGESTION_CASES, type SuggestionKind } from "../../content/suggestions";
import { signInHref } from "../../lib/auth/next";
import { submitSuggestion } from "../../lib/suggestions/actions";

const OPEN = "ws:suggest";

/**
 * Opens the page's Suggest a change for this thing from elsewhere on it: the request to edit a
 * community offers it in its note, as the lighter way.
 */
export const openSuggestion = (kind: SuggestionKind, subject: string) =>
  window.dispatchEvent(new CustomEvent(OPEN, { detail: { kind, subject } }));

/**
 * The way to suggest a change to anything the site shows, one dialog for every kind with the words
 * of its case (`SUGGESTION_CASES`): a button that opens a card asking what should change, which
 * sends it to whoever keeps the thing; once sent, the button closes with the seal and Sent. For a stranger, the button
 * goes to sign in and back. `kind` and `subject` name the thing as the database does, `what` as a
 * reader does ("Tucson"), and `back` is where signing in returns.
 */
export function SuggestChange({
  kind,
  subject,
  what,
  signedIn,
  back,
}: {
  kind: SuggestionKind;
  subject: string;
  what: string;
  signedIn: boolean;
  back: string;
}) {
  const words = SUGGESTION_CASES[kind];
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [why, setWhy] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();
  const button = useRef<HTMLSpanElement>(null);
  // Asked from elsewhere on the page (`openSuggestion`): the section it stands in opens, folded
  // as it may be, and the card with it.
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ kind: string; subject: string }>).detail;
      if (d?.kind !== kind || d.subject !== subject || sent) return;
      button.current?.closest("details")?.setAttribute("open", "");
      setOpen(true);
    };
    window.addEventListener(OPEN, on);
    return () => window.removeEventListener(OPEN, on);
  }, [kind, subject, sent]);
  if (!signedIn)
    return (
      <ButtonLink href={signInHref(back, "suggest")} size="small">
        {words.action}
      </ButtonLink>
    );
  return (
    <>
      {/* Held so a call from elsewhere can open the section it stands in. */}
      <span ref={button} className="contents">
        <Button size="small" disabled={sent} onClick={() => setOpen(true)}>
          {sent ? (
            <>
              <CheckSeal />
              {SUGGESTION.sent}
            </>
          ) : (
            words.action
          )}
        </Button>
      </span>
      <FieldDialog
        open={open}
        onClose={() => setOpen(false)}
        title={words.action}
        note={words.note(what)}
        busy={pending}
        error={why}
        saveLabel={SUGGESTION.save}
        canSave={body.trim() !== ""}
        onSave={() =>
          start(async () => {
            const failed = await submitSuggestion(kind, subject, body).catch(
              () => SUGGESTION.failed,
            );
            setWhy(failed);
            if (!failed) {
              setOpen(false);
              setBody("");
              setSent(true);
            }
          })
        }
      >
        <TextArea
          data-autofocus
          aria-label={words.placeholder}
          placeholder={words.placeholder}
          rows={4}
          maxLength={2000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </FieldDialog>
    </>
  );
}
