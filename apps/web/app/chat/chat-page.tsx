"use client";

import { PageSheetFrame } from "@ws/reader";
import { useEffect } from "react";
import { ChatView } from "../../components/reader-sheets/chat-view";
import { ASSISTANT } from "../../content/assistant";
import { releaseUnaskedSubject } from "../../lib/ai/chat-session";
import { readerStateFrom, withStack } from "../../lib/reader/href";
import {
  dropAsk,
  dropOverlays,
  provideChatHere,
  showSheets,
  useAddressSearch,
} from "../../lib/reader/overlay";
import { quranQuery } from "../../lib/reader/params";
import { openSearch } from "../../lib/search/open";

/**
 * The chat asked for while its page is open (the navbar's sparkle, Ask on a verse sheet over it).
 * A question comes in as the sheet's does, in the address with the sheets over the page lowered
 * (`?ask=`), so the chat starts a new conversation with it set in the composer; without one, the
 * sheets lower and the composer opens.
 */
const takeHere = (ask?: string) => {
  if (ask) {
    showSheets(withStack(`${window.location.pathname}${window.location.search}`, [], ask), true);
    return;
  }
  dropOverlays();
  openSearch();
};

/**
 * The chat on its page: the view its sheet shows, over the same conversation (`useChat`), with the
 * sheet's toolbar (Usage, Save, Share, History, New) at the head of the page beside its name, and the
 * site's dock as its composer. A first message may arrive in the address (`?ask=`), as the sheet's
 * does. The verses an answer cites open over the page, as anywhere on the site; the chat asked for
 * here is taken here, never raised over itself (`takeHere`).
 */
export function ChatPage() {
  useEffect(() => provideChatHere(takeHere), []);
  // The page is the chat at large: a work it was begun about, with nothing asked, is let go.
  useEffect(() => releaseUnaskedSubject(), []);
  const query = quranQuery(new URLSearchParams(useAddressSearch()));
  return (
    <PageSheetFrame title={ASSISTANT}>
      <ChatView first={query.ask ?? ""} state={readerStateFrom(query)} onStarted={dropAsk} />
    </PageSheetFrame>
  );
}
