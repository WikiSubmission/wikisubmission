import { isUuid } from "@ws/db";
import { Page, PageHeader, Text, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { AskPrompt } from "../../../components/ask-prompt";
import { AiSources, AiText } from "../../../components/reader-sheets/ai-text";
import { AskedQuestion } from "../../../components/reader-sheets/chat-attachment";
import { ASSISTANT } from "../../../content/assistant";
import type { AiSource } from "../../../lib/ai";
import { sharedChatHref } from "../../../lib/ai/chat-links";
import { shownQuestions } from "../../../lib/ai/chat-subject";
import { publicLibrary } from "../../../lib/library";
import { JsonLd } from "../../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../../lib/meta/page-meta";
import { plainState } from "../../../lib/reader/href";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ share: string }> };

/**
 * A shared chat, as its link reads it: anyone may, since its owner shared it. Null for a link
 * that names none; a read that fails throws, so a good link is never answered as not found.
 */
async function shared(share: string) {
  if (!isUuid(share)) return null;
  const { data, error } = await publicLibrary().rpc("ai_shared_conversation", { p_share: share });
  if (error) throw error;
  if (!data?.length) return null;
  return { title: data[0]?.title ?? "", at: data[0]?.shared_at ?? "", messages: data };
}

/** What a shared chat is called when it has no title of its own: the tab and the page alike. */
const titled = (title: string) => title || `A chat with ${ASSISTANT}`;

const meta = (share: string, title: string): PageMeta => ({
  kind: "page",
  title: titled(title),
  description: `A conversation with ${ASSISTANT}, shared from WikiSubmission. Ask your own question about scripture, religion, God, or what we believe.`,
  path: sharedChatHref(share),
  // The assistant's own card, never the chat's words: a preview cached by a messenger or a CDN
  // would show the question after its owner stopped sharing it.
  image: { kind: "page", p: "chat" },
  // A shared chat is reached by its link, never by search.
  index: false,
});

export async function generateMetadata({ params }: Props) {
  const share = (await params).share;
  const chat = await shared(share).catch(() => null);
  return pageMeta(meta(share, chat?.title ?? ""));
}

/**
 * A chat someone shared: its question and answers as they stood when it was shared, read-only,
 * the verses it cites opening over the page as anywhere on the site. An answer drawn from
 * staff-only material is never shown here, nor one saved from a browser, which the site cannot
 * vouch for as SubmissionAI's; its place says so. Then the way to ask one's own.
 */
export default async function SharedChat({ params }: Props) {
  const share = (await params).share;
  const chat = await shared(share);
  if (!chat) notFound();
  // Each question as it was typed, the verse or sura it was sent about as its attachment.
  const questions = shownQuestions(
    chat.messages.map((m) => ({ id: String(m.seq), role: m.role, text: m.text })),
    null,
  );
  const day = new Date(chat.at).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  return (
    <Page
      header={
        <PageHeader title={titled(chat.title)} lede={`A chat with ${ASSISTANT}, shared ${day}.`} />
      }
      backdrop="flourish"
    >
      <JsonLd page={meta(share, chat.title)} />
      <VStack spacing="xl" width="reading">
        <VStack as="ol" role="list" spacing="lg" aria-label="Conversation">
          {chat.messages.map((m) =>
            m.role === "user" ? (
              // The subject a question was sent with rides above it as its attachment.
              <li key={m.seq} className="chat-message flex flex-col items-end gap-xs">
                <AskedQuestion
                  text={questions.get(String(m.seq))?.text ?? m.text}
                  subject={questions.get(String(m.seq))?.subject ?? null}
                  state={plainState}
                />
              </li>
            ) : (
              <VStack as="li" key={m.seq} className="chat-message">
                {m.withheld ? (
                  <Text color="secondary">
                    This answer drew on Library material that is not shared.
                  </Text>
                ) : m.imported ? (
                  <Text color="secondary">
                    This answer was saved from a browser, so it is not shared.
                  </Text>
                ) : (
                  <>
                    <AiText
                      text={m.text}
                      state={plainState}
                      cards="whole"
                      sources={(m.sources ?? []) as AiSource[]}
                    />
                    <AiSources sources={(m.sources ?? []) as AiSource[]} state={plainState} />
                  </>
                )}
              </VStack>
            ),
          )}
        </VStack>
        <VStack spacing="sm">
          <Text font="heading">Ask your own question</Text>
          <AskPrompt />
        </VStack>
      </VStack>
    </Page>
  );
}
