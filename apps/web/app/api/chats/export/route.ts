import type { Row } from "@ws/db";
import { authClient, getViewer } from "../../../../lib/auth/server";
import { readAll } from "../../../../lib/read-all";

export const dynamic = "force-dynamic";

/** How many conversations are listed at a time. */
const PAGE = 500;

/** How many conversations' messages are read at once. */
const AT_ONCE = 8;

/**
 * Every saved chat of the signed-in account, as one JSON file: each conversation with its
 * messages in order, an answer the account can no longer read marked withheld, as History shows
 * it. Asked as the account, so its own rows alone are read. Never cached.
 */
export async function GET(): Promise<Response> {
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Sign in to download your chats." }, { status: 401 });
  const db = await authClient();
  const conversations: Array<
    Pick<Row<"ai_conversations">, "id" | "title" | "scope" | "created_at" | "updated_at">
  > = [];
  for (let page = 0; ; page++) {
    const { data, error } = await db
      .from("ai_conversations")
      .select("id, title, scope, created_at, updated_at")
      .order("created_at")
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (error) return Response.json({ error: "Your chats could not be read." }, { status: 500 });
    conversations.push(...data);
    if (data.length < PAGE) break;
  }
  const read = async (c: (typeof conversations)[number]) => {
    // A page at a time, in order: one answer stops at the API's row cap, which a long
    // conversation outgrows.
    const data = await readAll((from, to) =>
      db.rpc("ai_conversation_messages", { p_conversation: c.id }).order("seq").range(from, to),
    );
    return {
      ...c,
      messages: data.map((m) => ({
        role: m.role,
        text: m.text,
        sources: m.sources,
        status: m.status,
        imported: m.imported,
        withheld: m.withheld,
        at: m.created_at,
      })),
    };
  };
  const chats = [];
  try {
    for (let at = 0; at < conversations.length; at += AT_ONCE)
      chats.push(...(await Promise.all(conversations.slice(at, at + AT_ONCE).map(read))));
  } catch {
    return Response.json({ error: "Your chats could not be read." }, { status: 500 });
  }
  const day = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify({ exported: new Date().toISOString(), chats }, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="submissionai-chats-${day}.json"`,
      "cache-control": "no-store",
    },
  });
}
