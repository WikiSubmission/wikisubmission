"use client";

import { PageSheetAction, PageSheetActions, PageSheetBack, PageSheetButton } from "@ws/reader";
import { site } from "@ws/site";
import { designTokens } from "@ws/tokens";
import {
  ArrowGlyph,
  BoltGlyph,
  Bricks,
  Button,
  ButtonLink,
  CheckGlyph,
  Chip,
  ComposeGlyph,
  CopyGlyph,
  cn,
  DeeperGlyph,
  EllipsisGlyph,
  FieldDialog,
  focusRing,
  HistoryGlyph,
  HStack,
  Menu,
  Option,
  OptionGroup,
  OptionList,
  RefreshGlyph,
  ShareGlyph,
  Sheet,
  SparkleGlyph,
  Text,
  TrashGlyph,
  TypingIndicator,
  UsageGlyph,
  VStack,
} from "@ws/ui";
import { usePathname } from "next/navigation";
import { memo, type ReactNode, useEffect, useRef, useState } from "react";
import {
  ANSWER_MODE,
  ANSWERING_PROMPT,
  ASSISTANT,
  CUT_SHORT,
  FOLLOW_UPS,
  STILL_WORKING,
  STOPPED,
  STOPPED_EARLY,
  suraOpenings,
  suraSubject,
  UNWRITTEN,
  verseOpenings,
  WORK_OPENINGS,
} from "../../content/assistant";
import { TRY_AGAIN } from "../../content/errors";
import { scopeNote } from "../../content/search";
import { claimComposer, draftForChat } from "../../lib/ai/chat-composer";
import { useFast } from "../../lib/ai/chat-fast";
import {
  chatPrompt,
  useChat,
  useChatScope,
  useChatSura,
  useChatVerse,
  useChatWorkTitle,
} from "../../lib/ai/chat-hooks";
import { useChatOpenings } from "../../lib/ai/chat-openings";
import { guestShareable, removeSavedChats, saveThisChat } from "../../lib/ai/chat-saved";
import {
  type ChatMessage,
  carryOnSignIn,
  current,
  readChatIn,
  releaseUnaskedSubject,
  SIGN_IN_AGAIN,
  sendMessage,
  takeHandedScope,
} from "../../lib/ai/chat-session";
import { chatSubject, shownQuestions } from "../../lib/ai/chat-subject";
import { useViewer } from "../../lib/auth/viewer";
import type { ReaderState } from "../../lib/reader/href";
import { holdKeyboard } from "../../lib/reader/overlay";
import { inWork, quranWork } from "../../lib/reader/work";
import { useScopes } from "../../lib/search/scopes-context";
import { AllowanceSummary, allowanceTone, useAiAllowance } from "../ai-allowance";
import { Invitation } from "../reader/invitation";
import { readVersesAhead } from "../study-verse";
import { cardsIn, plainOf, upToUnreadCard } from "./ai-markup";
import { AiSources, AiText } from "./ai-text";
import { AnswerMode } from "./answer-mode";
import { AskedQuestion, ChatAttachment } from "./chat-attachment";
import { ChatHistory } from "./chat-history";
import { ShareChat, ShareChatDialog, ShareGuestChat, ShareGuestChatDialog } from "./share-chat";
import { useUnfurled } from "./unfurl";

/**
 * The chat, in a sheet over the page or on its own page (`/chat`, the same conversation). The dock
 * below is its composer while it is on top. A first
 * message can arrive in the address (`&ask=`: an opening offered on the page, Ask on a verse, or
 * Ask AI from search); it starts a new conversation and is set in the composer for the reader to
 * send (`draftForChat`), never sent for them, then dropped from the address. Without one, the
 * conversation in this tab carries on, an answer that was on its way while the sheet was down
 * included. A conversation begun about one verse (Ask on a verse, `beginVerseChat`) opens under
 * that verse's own card, and offers questions about it where the day's would be. What a
 * conversation is about (a verse, a sura, a work) is its attachment (`ChatAttachment`): over the
 * composer, to be let go, until the first question carries it, then above that question. The newest
 * question and its answer are kept in view, and beneath the last answer, once it is whole, up to
 * three questions to ask next. The reminder to verify sits at the foot of the sheet.
 */

/** How long an answer is on its way, with nothing written yet, before the chat says it is still coming. */
const STILL_WORKING_MS = 10_000;

/**
 * When each answer this tab is waiting on was first seen waiting, so a sheet raised again keeps its
 * count. Let go once the answer stops waiting, since Try again waits again under the same id.
 */
const waitingSince = new Map<string, number>();

/**
 * An answer on its way: the typing indicator, and past STILL_WORKING_MS a plain line that it is
 * still coming, since the dots alone say nothing of how long.
 */
function Waiting({ id, announce }: { id: string; announce: boolean }) {
  const [long, setLong] = useState(false);
  useEffect(() => {
    const since = waitingSince.get(id) ?? Date.now();
    waitingSince.set(id, since);
    const timer = setTimeout(
      () => setLong(true),
      Math.max(0, since + STILL_WORKING_MS - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [id]);
  return (
    <>
      <TypingIndicator label={ANSWERING_PROMPT} announce={announce} />
      {long ? (
        <Text font="caption" className="enter">
          {STILL_WORKING}
        </Text>
      ) : null}
    </>
  );
}

/**
 * The way on when a guest's day is spent: sign in, which opens a member's larger allowance, and
 * come back to this page with the chat still open, and this conversation in it to save
 * (`carryOnSignIn`).
 */
function SignInForMore() {
  const [href, setHref] = useState<string>(site.signIn);
  useEffect(() => {
    setHref(
      `${site.signIn}?next=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}`,
    );
  }, []);
  return (
    <ButtonLink variant="primary" href={href} onClick={carryOnSignIn}>
      Sign in
    </ButtonLink>
  );
}

/** A refusal for a day's allowance, which no retry clears before the day turns. */
const daily = (m: ChatMessage) =>
  m.failure?.reason === "member_daily" ||
  m.failure?.reason === "overview_daily" ||
  m.failure?.reason === "service_daily" ||
  m.failure?.reason === "service_budget";

export function ChatView({
  first,
  openers,
  state,
  onStarted,
}: {
  first: string;
  /** The questions offered where nothing has been said: the front page's, else the standing set. */
  openers?: string[] | undefined;
  state: ReaderState;
  /** Drops the first message from the address once sent. */
  onStarted: () => void;
}) {
  const { chat, ready, send, retry, reset } = useChat();
  // Before anything is sent below, so the first answer marks its cards in the reader's translation.
  useEffect(() => readChatIn(state.primary), [state.primary]);
  const { viewer, loading: whoLoading } = useViewer();
  // A saved chat is the account's: once the page knows no one is signed in (signed out, or on
  // another's device), it leaves this tab rather than stay readable here.
  useEffect(() => {
    if (!whoLoading && !viewer && chat.saved) reset();
  }, [whoLoading, viewer, chat.saved, reset]);
  // The account's saved chats in the conversation's place, from the toolbar, or at once where the
  // address asks for them (`&view=chats`, Settings' way in, as the app's Chats beside its switch).
  const [history, setHistory] = useState(false);
  // Read as the sheet first draws, before the account is known and the address is tidied.
  const [askedChats] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("view") === "chats",
  );
  useEffect(() => {
    if (viewer && askedChats) setHistory(true);
  }, [viewer, askedChats]);
  const [usage, setUsage] = useState(false);
  // The bar's More (Share chat, Delete chat), as the app's, and what it opens.
  const [more, setMore] = useState(false);
  const moreControl = useRef<HTMLSpanElement>(null);
  const [sharing, setSharing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const [chatScope, setChatScope] = useChatScope();
  const workTitle = useChatWorkTitle();
  const verse = useChatVerse();
  const sura = useChatSura();
  const [saving, setSaving] = useState<"" | "saving" | "failed" | "full">("");
  // A chat about one work opens on questions any work answers, one about a verse or a sura on
  // questions about it, in their order; the day's are about everything.
  const dayOpenings = useChatOpenings(openers);
  const openings = workTitle
    ? WORK_OPENINGS
    : verse
      ? verseOpenings(verse)
      : sura
        ? suraOpenings(sura.n)
        : dayOpenings;
  // What the chat was begun about, as its invitation names it: a work, a verse or a sura.
  const subject = workTitle || verse || (sura ? suraSubject(sura.n) : "");
  // The subject as the chat attaches it: over the composer before anything is asked, then above
  // the question that carried it, each question shown as it was typed (`shownQuestions`).
  const attached = chatSubject(chat);
  const questions = shownQuestions(chat.messages, attached);
  const [fast, setFast] = useFast();
  const scopes = useScopes();
  const path = usePathname();
  const reader = inWork(quranWork, path);
  const [now, setNow] = useState(0);
  // The first message last taken from the address, so the same one is set once, and a new one
  // (asked again from the chat's own page) is set too.
  const takenFirst = useRef("");

  useEffect(() => claimComposer(send), [send]);

  useEffect(() => {
    for (const m of chat.messages) if (m.status !== "pending") waitingSince.delete(m.id);
  }, [chat.messages]);

  // A question brought from search starts a new conversation in the scope it was searched in.
  // Opened from search with nothing to ask, the chat takes that scope only while nothing has been
  // asked in it, since a conversation keeps its own.
  useEffect(() => {
    if (!ready) return;
    if (!first) {
      takenFirst.current = "";
      const scope = takeHandedScope();
      if (scope && !current().messages.length) setChatScope(scope);
      return;
    }
    if (takenFirst.current === first) return;
    takenFirst.current = first;
    reset();
    const scope = takeHandedScope();
    if (scope) setChatScope(scope);
    draftForChat(first);
    onStarted();
  }, [ready, first, reset, onStarted, setChatScope]);

  // A message sent scrolls the sheet to its foot, the waiting answer at the bottom; an answer that
  // begins to arrive brings its question to the top, once, so the question and the answer are read
  // together and a reader who scrolls while it is written is left where they are.
  const count = chat.messages.length;
  // Share, from More as under the last answer: a kept chat, or a guest's the service can keep.
  const shareable =
    !chat.messages.some((m) => m.status === "pending" || m.status === "writing") &&
    ((Boolean(viewer) && chat.saved) || guestShareable(chat));
  const last = chat.messages.at(-1);
  const asked = chat.messages.at(-2);
  // The account's allowance for Usage, read again as each answer lands.
  const allowance = useAiAllowance({
    on: Boolean(viewer),
    again: `${count}:${last?.status ?? ""}`,
  });
  // A refusal that clears at a time: a wait, or a day's allowance, whose Try again waits for it.
  const retryAt = last?.failure?.retryAt;
  useEffect(() => {
    if (!retryAt) return;
    setNow(Date.now());
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, retryAt - Date.now()) + 10);
    return () => clearTimeout(timer);
  }, [retryAt]);
  const arrived = useRef<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new message, or its answer landing, is the trigger
  useEffect(() => {
    if (!last) return;
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth";
    const el = document.getElementById(`message-${last.id}`);
    if (last.status === "pending") {
      arrived.current = null;
      // The sheet scrolls on its own; on the chat's page, the window does.
      const body = el?.closest("[data-sheet-body]");
      if (body) body.scrollTo({ top: body.scrollHeight, behavior });
      // On the page, the waiting answer at the foot of the window, just above the dock.
      else el?.scrollIntoView({ behavior, block: "end" });
    } else if (arrived.current !== last.id) {
      arrived.current = last.id;
      const question =
        asked?.role === "user" ? document.getElementById(`message-${asked.id}`) : null;
      // In the sheet the question goes to the top; on the chat's page, only as far as keeps it
      // in view, so a short conversation never scrolls the page past its foot to the footer.
      const page = !el?.closest("[data-sheet-body]");
      (question ?? el)?.scrollIntoView({ behavior, block: page ? "nearest" : "start" });
    }
  }, [count, last?.status]);

  return (
    <VStack spacing="lg" data-sheet-fill>
      <Text as="h1" font="title" className="sr-only">
        Chat with {ASSISTANT}
      </Text>
      {/* History is a page pushed inside the chat: its way back stands at the bar's leading end. */}
      {history ? <PageSheetBack label="Chat" onBack={() => setHistory(false)} /> : null}
      {/* The toolbar as the app's bar holds it: Usage first, saving this conversation, New chat
          once anything is said, and More last, which holds the rest as the app's More does. */}
      {history ? null : (
        <PageSheetActions>
          {/* How much of the day's allowance is left, the glyph in its tone, as the app's gauge. */}
          {viewer && allowance ? (
            <PageSheetButton aria-label="Usage" title="Usage" onClick={() => setUsage(true)}>
              <UsageGlyph color={allowanceTone(allowance)} />
            </PageSheetButton>
          ) : null}
          {/* A conversation begun before signing in is kept only at the reader's asking. One that
              only opens on an overview is saved by its first follow-up, so it offers nothing yet. */}
          {viewer && count && !chat.saved && !(chat.seed && count === 2) && !history ? (
            <PageSheetAction
              disabled={
                saving === "saving" ||
                saving === "full" ||
                chat.messages.some((m) => m.status === "pending" || m.status === "writing")
              }
              onClick={() => {
                setSaving("saving");
                saveThisChat()
                  .then(() => setSaving(""))
                  // The account has saved as many chats as a day, or in all, allows.
                  .catch((e: { code?: string }) =>
                    setSaving(e?.code === "54000" ? "full" : "failed"),
                  );
              }}
            >
              {saving === "failed"
                ? "Not saved. Try again"
                : saving === "full"
                  ? "Saved chats are at their limit"
                  : "Save this chat"}
            </PageSheetAction>
          ) : null}
          {/* New chat stands in the bar beside More, as the app's compose does. */}
          {count ? (
            <PageSheetButton aria-label="New chat" title="New chat" onClick={reset}>
              <ComposeGlyph />
            </PageSheetButton>
          ) : null}
          <span ref={moreControl} className="inline-flex">
            <PageSheetButton
              aria-label="More"
              title="More"
              aria-haspopup="dialog"
              aria-expanded={more}
              onClick={() => setMore((m) => !m)}
            >
              <EllipsisGlyph />
            </PageSheetButton>
          </span>
        </PageSheetActions>
      )}
      <Menu
        anchor={moreControl}
        open={more}
        onClose={() => setMore(false)}
        trailing
        aria-label="Chat"
      >
        {/* As the app's More: an account's Chats, how deep the next answer goes, then what the
            answers draw on while nothing is said, or once something is, Share chat and Delete
            chat. Each with its glyph, as the app's menu sets them. */}
        <OptionList>
          {viewer ? (
            <OptionGroup>
              <Option
                title="Chats"
                leading={<HistoryGlyph />}
                onClick={() => {
                  setMore(false);
                  setHistory(true);
                }}
              />
            </OptionGroup>
          ) : null}
          {viewer ? (
            <OptionGroup heading={ANSWER_MODE.label}>
              <Option
                title={ANSWER_MODE.fast}
                leading={<BoltGlyph />}
                selected={fast}
                onClick={() => {
                  setMore(false);
                  setFast(true);
                }}
              />
              <Option
                title={ANSWER_MODE.deeper}
                leading={<DeeperGlyph />}
                selected={!fast}
                onClick={() => {
                  setMore(false);
                  setFast(false);
                }}
              />
            </OptionGroup>
          ) : null}
          {count === 0 ? (
            <OptionGroup heading="Answers from">
              {workTitle ? (
                <Option title={workTitle} selected onClick={() => setMore(false)} />
              ) : null}
              {scopes.map((sc) => (
                <Option
                  key={sc.id}
                  title={sc.label}
                  subtitle={scopeNote(sc)}
                  selected={!workTitle && sc.id === chatScope}
                  onClick={() => {
                    setMore(false);
                    setChatScope(sc.id);
                  }}
                />
              ))}
            </OptionGroup>
          ) : (
            <OptionGroup>
              {shareable ? (
                <Option
                  title="Share chat"
                  leading={<ShareGlyph />}
                  onClick={() => {
                    setMore(false);
                    setSharing(true);
                  }}
                />
              ) : null}
              <Option
                title="Delete chat"
                leading={<TrashGlyph />}
                destructive
                onClick={() => {
                  setMore(false);
                  setDeleteFailed(false);
                  setDeleting(true);
                }}
              />
            </OptionGroup>
          )}
        </OptionList>
      </Menu>
      {viewer && chat.saved ? (
        <ShareChatDialog id={chat.id} open={sharing} onClose={() => setSharing(false)} />
      ) : (
        <ShareGuestChatDialog open={sharing} onClose={() => setSharing(false)} />
      )}
      <FieldDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        title="Delete this chat?"
        note={
          chat.saved
            ? "It is removed from your chats on every device. This cannot be undone."
            : "This cannot be undone."
        }
        destructive
        busy={deleteBusy}
        error={deleteFailed ? "The chat was not deleted. Try again." : null}
        saveLabel="Delete"
        onSave={() => {
          // A kept conversation goes from the account, which starts the chat over; a guest's,
          // kept nowhere, simply goes.
          if (!chat.saved) {
            reset();
            setDeleting(false);
            return;
          }
          setDeleteBusy(true);
          removeSavedChats(chat.id)
            .then(() => setDeleting(false))
            .catch(() => setDeleteFailed(true))
            .finally(() => setDeleteBusy(false));
        }}
      />
      <Sheet open={usage} onClose={() => setUsage(false)} title="Usage">
        <VStack spacing="sm">
          <AllowanceSummary />
          <Text font="caption">
            Each account has a day's worth of messages, a few of them deeper answers. When they run
            out, the chat waits for the next day.
          </Text>
        </VStack>
      </Sheet>
      {history ? (
        <ChatHistory onOpened={() => setHistory(false)} />
      ) : count === 0 ? (
        <Invitation
          anchored
          glyph={<SparkleGlyph className="glyph-text" />}
          // A chat begun from a work's page, a verse or a sura names it, as the app's does, with
          // no stop after the title, which may carry its own punctuation.
          title={subject ? chatPrompt("empty", subject) : `${chatPrompt("empty")}.`}
          // The answer mode named before the first question, as the app's does, for an account.
          under={viewer ? <AnswerMode face="pill" allowance={allowance} /> : null}
          // Buttons, not links: a link here would also be followed by the frame, sending twice.
          // A verse's or a sura's questions keep their order, so they wrap as they come rather
          // than as bricks.
          tries={
            !openings ? null : (verse || sura) && !workTitle ? (
              openings.map((q) => <Ask key={q} question={q} />)
            ) : (
              <Bricks label="Questions to ask" shuffle={!workTitle}>
                {openings.map((q) => (
                  <Ask key={q} question={q} />
                ))}
              </Bricks>
            )
          }
        />
      ) : (
        <>
          {/* Safari drops a list's semantics once its markers are hidden; the role keeps them. */}
          {/* As a thread of messages: an answer close under its question, a new question a step
              apart from the turn before it, each coming in as it is sent. */}
          <VStack as="ol" role="list" spacing="md" aria-label="Conversation">
            {chat.messages.map((m) =>
              m.role === "user" ? (
                // The subject it carried rides above it at the trailing side, as an attachment
                // sent with a message does.
                <li
                  key={m.id}
                  id={`message-${m.id}`}
                  className="chat-message enter flex flex-col items-end gap-xs not-first:mt-sm"
                >
                  <AskedQuestion
                    text={questions.get(m.id)?.text ?? m.text}
                    subject={questions.get(m.id)?.subject ?? null}
                    state={state}
                  />
                </li>
              ) : (
                <VStack
                  as="li"
                  key={m.id}
                  id={`message-${m.id}`}
                  aria-busy={m.status === "pending" || m.status === "writing"}
                  className="chat-message enter"
                >
                  {m.status === "pending" ? (
                    // In the reader the dock, the chat's composer, says the wait from its status
                    // region; over another page there is no dock to say it.
                    <Waiting id={m.id} announce={!reader} />
                  ) : m.withheld ? (
                    <Text color="secondary">
                      This answer drew on Library material your account can no longer read.
                    </Text>
                  ) : m.text ? (
                    <Answer message={m} state={state} />
                  ) : null}
                  {/* What to do with a whole answer: Copy, and under the last, Share the chat. */}
                  {!m.status && m.text && !m.withheld ? (
                    <AnswerActions
                      text={m.text}
                      share={
                        m.id === chat.messages.at(-1)?.id ? (
                          viewer && chat.saved ? (
                            <ShareChat id={chat.id} />
                          ) : !chat.saved && guestShareable(chat) ? (
                            <ShareGuestChat />
                          ) : null
                        ) : null
                      }
                    />
                  ) : null}
                  {/* What to ask next, beneath the last answer once it is whole: never while it
                      is written, nor under a refusal, a stop or an answer cut short. */}
                  {m.id === last?.id &&
                  !m.status &&
                  m.text &&
                  !m.withheld &&
                  m.followUps?.length ? (
                    <FollowUps questions={m.followUps} />
                  ) : null}
                  {m.status === "failed" || m.status === "stopped" ? (
                    // With words written, a short line beneath them; with none, a notice of its
                    // own on the card, as the app sets one, so it reads as an outcome, not a gap.
                    <HStack
                      wrap
                      spacing="sm"
                      {...(m.text ? {} : { className: "card-surface rounded-card p-md" })}
                    >
                      <Text color={m.text ? "secondary" : "primary"}>
                        {m.failure?.message ??
                          (m.status === "stopped"
                            ? m.text
                              ? STOPPED
                              : STOPPED_EARLY
                            : m.text
                              ? CUT_SHORT
                              : UNWRITTEN)}
                      </Text>
                      {/* A guest's day is spent: signing in opens a member's larger allowance. A
                          saved chat whose session lapsed is carried on by signing in again. */}
                      {m.failure?.reason === "guest_daily" ||
                      m.failure?.message === SIGN_IN_AGAIN ? (
                        <SignInForMore />
                      ) : m.failure?.reason === "deep_daily" ? (
                        <Button
                          size="small"
                          variant="glass"
                          onClick={() => {
                            setFast(true);
                            retry(m.id);
                          }}
                        >
                          Use Fast
                        </Button>
                      ) : m.failure?.kind === "declined" ||
                        (daily(m) && (m.failure?.retryAt ?? 0) > now) ? null : (
                        // A declined question is declined again, so nothing offers to ask it
                        // again; a day's allowance spent offers it once the day has turned.
                        <Button
                          size="small"
                          variant="glass"
                          disabled={Boolean(
                            (m.failure?.reason === "burst" || m.failure?.reason === "busy") &&
                              m.failure.retryAt &&
                              m.failure.retryAt > now,
                          )}
                          onClick={() => retry(m.id)}
                        >
                          <RefreshGlyph aria-hidden />
                          {TRY_AGAIN}
                        </Button>
                      )}
                    </HStack>
                  ) : null}
                </VStack>
              ),
            )}
          </VStack>
        </>
      )}
      {/* The foot of the sheet, just above the dock, however short the conversation: it reaches
          into the room the sheet keeps for the dock, so it reads as the composer's own. Before
          anything is asked, what the chat was begun about as an attachment waiting to be sent,
          its dismiss letting the subject go. It keeps the composer's width, the reading column,
          narrower than the chat's own: the attachment's edge is the composer's edge. */}
      {!history && count === 0 && attached ? (
        <VStack spacing="sm" width="reading" className="-mb-sm mx-auto mt-auto w-full">
          <ChatAttachment subject={attached} onDismiss={releaseUnaskedSubject} />
        </VStack>
      ) : null}
    </VStack>
  );
}

/**
 * A question offered to ask, as a chip that fills the composer for the reader to send or change,
 * never sent for them. The keyboard comes up within the tap, then stays for the composer.
 */
function Ask({ question }: { question: string }) {
  return (
    <Chip
      onClick={() => {
        holdKeyboard();
        draftForChat(question);
      }}
    >
      {question}
    </Chip>
  );
}

/**
 * Up to three questions to ask next beneath the last answer, the ones the service wrote from the
 * question and the answer a moment after it was whole; none come, none show. A part of its own set
 * as the sources' parts are: a quiet label, then each question whole on a row of its own under a
 * hairline, wrapping where it is long, an arrow at its end. A press asks it, as if typed and sent;
 * the composer keeps what was being written in it. As the app's (`related`).
 */
function FollowUps({ questions }: { questions: readonly string[] }) {
  return (
    <VStack spacing="xs" className="enter pt-sm">
      <Text font="caption" id="follow-ups">
        {FOLLOW_UPS.label}
      </Text>
      <ul aria-labelledby="follow-ups">
        {questions.map((q) => (
          <li key={q} className="border-t border-hairline-1">
            <button
              type="button"
              onClick={() => void sendMessage(q)}
              className={cn(
                "group flex min-h-hit w-full items-center gap-sm rounded-control py-sm text-start",
                focusRing,
              )}
            >
              <Text as="span" color="primary" className="min-w-0 flex-1">
                {q}
              </Text>
              <ArrowGlyph color="tertiary" className="shrink-0" />
            </button>
          </li>
        ))}
      </ul>
    </VStack>
  );
}

/**
 * An answer, written in a word at a time as it arrives, its sources added once the words have
 * caught up with the finished answer. An answer that is not changing is not drawn again as a new
 * one streams in below it. One written in front of the reader is said once it is finished, from a
 * region that has stood empty since it began, so a screen reader hears the answer and not only the
 * wait; an answer already there when the chat opens is not said again.
 */
/**
 * Small pills beneath a whole answer with their words, as the app's are: Copy, which says for a
 * moment that it has, and under the last answer Share the chat. Copy takes the answer as a reader
 * sees it, its marks gone and its links as their words, never the markup beneath.
 */
function AnswerActions({ text, share }: { text: string; share: ReactNode }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), designTokens.motion.duration.pause.ms);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <HStack spacing="xs" wrap>
      <Button
        size="small"
        variant="glass"
        onClick={() => {
          navigator.clipboard.writeText(plainOf(text)).then(
            () => setCopied(true),
            () => setCopied(false),
          );
        }}
      >
        {copied ? <CheckGlyph aria-hidden /> : <CopyGlyph aria-hidden />}
        {copied ? "Copied" : "Copy"}
      </Button>
      {share}
    </HStack>
  );
}

/** The longest an answer waits on one verse's read before its card stands without its words. */
const CARD_WAIT_MS = 2500;

/**
 * An answer being written, as far as its cards are ready: each verse is read as its key arrives,
 * and what follows a card waits until the card has its words, so it comes in whole. One already
 * written when it is first drawn is given whole.
 */
function useReadCards(text: string, live: boolean, state: ReaderState): string {
  const [arriving] = useState(live);
  const [read, setRead] = useState<ReadonlySet<string>>(new Set());
  const asked = useRef(new Set<string>());
  const shows = arriving ? cardsIn(text).join(" ") : "";
  useEffect(() => {
    for (const key of shows.split(" ").filter(Boolean)) {
      if (asked.current.has(key)) continue;
      asked.current.add(key);
      const waited = new Promise((resolve) => setTimeout(resolve, CARD_WAIT_MS));
      Promise.race([readVersesAhead([key], state), waited]).then(() =>
        setRead((was) => new Set(was).add(key)),
      );
    }
  }, [shows, state]);
  return arriving ? upToUnreadCard(text, read) : text;
}

const Answer = memo(function Answer({
  message,
  state,
}: {
  message: ChatMessage;
  state: ReaderState;
}) {
  const live = message.status === "writing";
  const ready = useReadCards(message.text, live, state);
  const shown = useUnfurled(ready, live || ready.length < message.text.length);
  const writing = live || shown.length < message.text.length;
  const watched = useRef(writing);
  const [said, setSaid] = useState("");
  useEffect(() => {
    if (writing) watched.current = true;
    else if (watched.current) {
      watched.current = false;
      setSaid(plainOf(message.text));
    }
  }, [writing, message.text]);
  return (
    <VStack className="enter">
      <span role="status" className="sr-only">
        {said}
      </span>
      <AiText
        text={shown}
        state={state}
        streamed
        cards={writing ? "writing" : "whole"}
        sources={message.sources}
      />
      {!writing && message.sources ? <AiSources sources={message.sources} state={state} /> : null}
    </VStack>
  );
});
