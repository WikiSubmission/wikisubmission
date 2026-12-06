/*
 * The chat's composer, opened from a link to the chat (the front page's Ask card) in the same tap,
 * before the chat has arrived: a phone raises its keyboard only for a focus made inside the tap.
 * The reader's dock provides it and the link rule calls it. It lives apart from both, so the site's
 * citation sheets, which share the link rule, do not carry the dock into every page.
 */
let composer: (() => void) | null = null;

export const openComposer = () => composer?.();

/** The dock offers its composer for as long as it is mounted. Returns the release. */
export function provideComposer(open: () => void) {
  composer = open;
  return () => {
    if (composer === open) composer = null;
  };
}

/*
 * A new chat, asked for by a link (the front page's composer and New chat tile) in the same tap:
 * the chat's store starts one, unless the open conversation is still answering. The store
 * provides it as it loads, so the link rule needs nothing of the store itself.
 */
let newChat: (() => void) | null = null;

export const startNewChat = () => newChat?.();

export function provideNewChat(start: () => void) {
  newChat = start;
}
