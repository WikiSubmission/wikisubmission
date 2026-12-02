import { site } from "@ws/site";
import { Shell } from "@ws/ui";
import { ASSISTANT } from "../../content/assistant";
import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";
import { ChatPage } from "./chat-page";

const meta: PageMeta = {
  kind: "page",
  title: ASSISTANT,
  description: `Ask ${ASSISTANT} about scripture, religion, God, or what we believe, answered from our vast library and its sources.`,
  path: site.chat,
  image: { kind: "page", p: "chat" },
  // A conversation is the reader's own, so the page stays out of search results.
  index: false,
};
export const metadata = pageMeta(meta);

/**
 * SubmissionAI's chat as a page of its own: the conversation its sheet holds, the same one, which
 * the sheet's Expand opens. It draws its own main, as the sheet's page has no page air: the frame
 * sets its bar a breath under the navbar and fills the window down to the dock.
 */
export default function Chat() {
  return (
    <main id="content" className="flex-1">
      <Shell width="narrow">
        <JsonLd page={meta} />
        <ChatPage />
      </Shell>
    </main>
  );
}
