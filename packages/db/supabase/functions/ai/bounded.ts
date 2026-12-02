// How the service reads words a caller sends: trimmed, cut to a length, its spaces single, cut to
// a count of words. A question is sealed in the form the task read it in (seal.ts), so the bounds
// are named here for the task that reads and the seal that checks.

/** Text as a task reads it: at most `chars` characters, then at most `words` words, single spaced. */
export const bounded = (raw: unknown, chars: number, words: number) => {
  const text = (typeof raw === "string" ? raw : "").trim().slice(0, chars);
  return text.split(/\s+/).filter(Boolean).slice(0, words).join(" ");
};

/** A chat's message, and the words an overview is asked for. */
export const asMessage = (raw: unknown) => bounded(raw, 1000, 200);
export const asOverviewQuery = (raw: unknown) => bounded(raw, 200, 12);
