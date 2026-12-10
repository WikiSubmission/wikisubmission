"use client";

import {
  BookGlyph,
  CloseGlyph,
  cn,
  DocumentGlyph,
  focusRing,
  GlyphButton,
  LinkElement,
  Text,
} from "@ws/ui";
import { removeSubject, suraSubject, verseSubject } from "../../content/assistant";
import type { ChatSubject } from "../../lib/ai/chat-subject";
import { keyOf } from "../../lib/daily";
import { type ReaderState, suraHref, verseHref } from "../../lib/reader/href";

/** What an attachment says: the thing's name, and for a sura its title beneath. */
function wordsOf(subject: ChatSubject): { name: string; detail?: string | undefined } {
  switch (subject.kind) {
    case "verse":
      return { name: verseSubject(subject.key) };
    case "sura":
      return { name: suraSubject(subject.n), detail: subject.title };
    case "work":
      return { name: subject.title };
  }
}

/** Where an attachment leads: the verse's sheet, or the sura; a work's leads nowhere. */
function hrefOf(subject: ChatSubject, state: ReaderState): string | undefined {
  if (subject.kind === "sura") return suraHref(state, subject.n);
  if (subject.kind !== "verse") return undefined;
  const at = keyOf(subject.key);
  return at ? verseHref(state, at.chapter, at.verse) : undefined;
}

/**
 * What a conversation was begun about (a verse, a sura, a Library work), drawn as an attachment
 * is in a messaging app, as the app's `ChatAttachment`: a small card on the fill the reader's own
 * bubble stands on, the kind's glyph bare in the second ink, the name, and for a sura its title
 * beneath. Before anything is asked it stands at the foot of the chat over the composer with a
 * dismiss (`onDismiss`), which lets the subject go; once asked it rides above the question that
 * carried it, at the trailing side, and opens the verse or the sura it names in the reader's
 * languages (`state`). The one way a chat, open or shared, shows its subject.
 */
export function ChatAttachment({
  subject,
  state,
  onDismiss,
  className,
}: {
  subject: ChatSubject;
  /** The reader's languages, for the link to what it names; with none it is no link. */
  state?: ReaderState | undefined;
  onDismiss?: (() => void) | undefined;
  className?: string;
}) {
  const { name, detail } = wordsOf(subject);
  const href = state && !onDismiss ? hrefOf(subject, state) : undefined;
  const Glyph = subject.kind === "work" ? DocumentGlyph : BookGlyph;
  const face = cn("flex min-w-0 items-center gap-sm py-sm ps-md", onDismiss ? "pe-0" : "pe-md");
  const body = (
    <>
      <Glyph color="secondary" aria-hidden className="shrink-0" />
      <span className="flex min-w-0 flex-col">
        <Text as="span" font="label" color="primary" className="line-clamp-2">
          {name}
        </Text>
        {detail ? (
          <Text as="span" font="subhead" color="secondary" className="line-clamp-2">
            {detail}
          </Text>
        ) : null}
      </span>
    </>
  );
  return (
    <div
      className={cn(
        "flex w-fit max-w-full items-center rounded-card bg-fill",
        onDismiss && "gap-xs pe-xs",
        className,
      )}
    >
      {href ? (
        <LinkElement href={href} className={cn(face, "rounded-card", focusRing)}>
          {body}
        </LinkElement>
      ) : (
        <span className={face}>{body}</span>
      )}
      {onDismiss ? (
        <GlyphButton aria-label={removeSubject(name)} onClick={onDismiss}>
          <CloseGlyph />
        </GlyphButton>
      ) : null}
    </div>
  );
}

/**
 * A question asked, in its bubble at the trailing side, with the subject it was sent about as its
 * attachment above it, in the open chat and on a shared one alike.
 */
export function AskedQuestion({
  text,
  subject,
  state,
}: {
  text: string;
  subject: ChatSubject | null;
  state: ReaderState;
}) {
  return (
    <>
      {subject ? <ChatAttachment subject={subject} state={state} className="chat-bubble" /> : null}
      <Text color="primary" dir="auto" className="chat-bubble rounded-card px-md py-sm">
        {text}
      </Text>
    </>
  );
}
