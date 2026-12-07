"use client";

import { Button, ChevronGlyph, ChipLink, Rail, SparkleGlyph, VStack } from "@ws/ui";
import type { MouseEvent } from "react";
import { ASK_ACTION } from "../content/assistant";
import { BEFORE_SEARCH } from "../content/search";
import { aiConfigured } from "../lib/ai";
import { chatAnew, handScopeToChat } from "../lib/ai/chat-session";
import { chatsHref, plainState } from "../lib/reader/href";
import { openOverlay } from "../lib/reader/overlay";
import { EVERYTHING, type ScopeId } from "../lib/search/scopes";
import { RecentRow, useLatestChats } from "./recent-row";

/**
 * What stands before a search, as the app's search holds it (`BeforeSearch`): the way to ask
 * SubmissionAI rather than search, with Chats beside it (the whole list) while the account has
 * any; then Recent (`RecentRow`), history's latest few of every kind with the latest chats. In the
 * site search's dock (`dock`) the controls take the glass and a choice goes through `onChoose`,
 * which closes the dock; on the empty results page they are the page's own.
 */
export function BeforeSearch({
  scope = EVERYTHING,
  dock = false,
  onChoose,
  onLeave,
}: {
  /** Where an answer draws on, as the search was set. */
  scope?: ScopeId;
  dock?: boolean;
  /** Opens an address from the dock, which closes it. */
  onChoose?: (href: string) => void;
  /** The dock closing before the chat or History rises over the page. */
  onLeave?: () => void;
}) {
  const chats = useLatestChats();

  // A link chosen in the dock goes through it, so the dock closes as it opens.
  const through = (href: string) =>
    onChoose
      ? {
          onClick: (e: MouseEvent) => {
            e.preventDefault();
            onChoose(href);
          },
        }
      : {};
  const ask = () => {
    onLeave?.();
    chatAnew();
    handScopeToChat(scope);
    openOverlay({ kind: "chat" });
  };
  const glass = dock ? ({ variant: "glass" } as const) : {};

  return (
    <VStack spacing="md">
      {aiConfigured ? (
        <Rail className="gap-xs">
          <Button {...glass} onClick={ask}>
            <SparkleGlyph color="accent" />
            {ASK_ACTION}
          </Button>
          {chats.length ? (
            <ChipLink {...glass} href={chatsHref(plainState)} {...through(chatsHref(plainState))}>
              {BEFORE_SEARCH.chats}
              <ChevronGlyph />
            </ChipLink>
          ) : null}
        </Rail>
      ) : null}
      <RecentRow chats={chats} dock={dock} onChoose={onChoose} onLeave={onLeave} />
    </VStack>
  );
}
