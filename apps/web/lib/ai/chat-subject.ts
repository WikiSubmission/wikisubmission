import { aboutSura, aboutVerse } from "../../content/assistant.ts";

/**
 * What a conversation was begun about, as the chat attaches it: one verse (Ask on a verse), one
 * sura (Ask in a sura's menu) or one Library work (Ask on a work's page). The app holds the same
 * three (`ChatSubject` in `AssistantHome.swift`).
 */
export type ChatSubject =
  | { kind: "verse"; key: string }
  | { kind: "sura"; n: number; title?: string | undefined }
  | { kind: "work"; title: string };

/** The fields of a conversation that say what it is about. */
export interface Subjected {
  verse?: string | undefined;
  sura?: number | undefined;
  suraTitle?: string | undefined;
  workTitle?: string | undefined;
}

/** What a conversation is about, or null for one about everything. */
export function chatSubject(c: Subjected): ChatSubject | null {
  if (c.workTitle) return { kind: "work", title: c.workTitle };
  if (c.verse) return { kind: "verse", key: c.verse };
  if (c.sura) return { kind: "sura", n: c.sura, title: c.suraTitle || undefined };
  return null;
}

const literal = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/*
 * The lead a first question is sent with where it does not name its verse or sura, read back
 * from the words that write it (`aboutVerse`, `aboutSura`), so the two never part.
 */
const VERSE_LEAD = new RegExp(
  `^${literal(aboutVerse("KEY", "")).replace("KEY", "(\\d{1,3}:\\d{1,3})")}`,
);
const SURA_LEAD = new RegExp(`^${literal(aboutSura(0, "")).replace("0", "(\\d{1,3})")}`);

/**
 * A question sent with its subject named ahead of it, split back into the subject and the
 * question as it was typed, so the bubble shows the question and the subject rides as its
 * attachment; null for a question sent as typed. A saved conversation keeps the sent words alone,
 * so this is how its subject is found again.
 */
export function splitAbout(text: string): { subject: ChatSubject; question: string } | null {
  const verse = VERSE_LEAD.exec(text);
  if (verse?.[1]) {
    const question = text.slice(verse[0].length);
    return question ? { subject: { kind: "verse", key: verse[1] }, question } : null;
  }
  const sura = SURA_LEAD.exec(text);
  const n = Number(sura?.[1]);
  if (sura && Number.isInteger(n) && n >= 1 && n <= 114) {
    const question = text.slice(sura[0].length);
    return question ? { subject: { kind: "sura", n }, question } : null;
  }
  return null;
}

/**
 * The user's messages as the chat shows them: each one's words as typed and, on the one that
 * carried the conversation's subject, that subject as its attachment. The first question carries
 * it; one sent with its subject named ahead of it carries that one, with the sura's name where
 * the conversation knows it.
 */
export function shownQuestions(
  messages: readonly { id: string; role: string; text: string }[],
  subject: ChatSubject | null,
): Map<string, { text: string; subject: ChatSubject | null }> {
  const shown = new Map<string, { text: string; subject: ChatSubject | null }>();
  const first = messages.find((m) => m.role === "user");
  for (const m of messages) {
    if (m.role !== "user") continue;
    const split = splitAbout(m.text);
    if (split) {
      const named =
        split.subject.kind === "sura" && subject?.kind === "sura" && subject.n === split.subject.n
          ? subject
          : split.subject;
      shown.set(m.id, { text: split.question, subject: named });
    } else {
      shown.set(m.id, { text: m.text, subject: m === first ? subject : null });
    }
  }
  return shown;
}
