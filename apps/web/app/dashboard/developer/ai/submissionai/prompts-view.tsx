import "server-only";

import { AI_PROMPTS } from "@ws/db/contract";
import { DisclosureGroup } from "@ws/ui";
import { authClient } from "../../../../../lib/auth/server";
import { When } from "../../../_frame/local-time";
import { ReadFailed } from "../read-failed";
import { PromptEditor } from "./prompt-editor";

/**
 * What SubmissionAI is told, by use: one row each in a grouped list, opening in place to its
 * text. A change reaches the next answers within a minute; an empty prompt is the default the
 * code ships.
 */
export async function PromptsView({ editable }: { editable: boolean }) {
  const db = await authClient();
  const prompts = await db.from("ai_prompts").select("id, body, updated_at");
  if (prompts.error) return <ReadFailed>Prompts could not be loaded.</ReadFailed>;
  const rows = new Map(prompts.data.map((r) => [r.id, r]));
  return (
    <DisclosureGroup>
      {AI_PROMPTS.map((prompt) => {
        const row = rows.get(prompt.id);
        return (
          <PromptEditor
            key={prompt.id}
            id={prompt.id}
            title={prompt.title}
            note={prompt.note}
            fallback={prompt.body}
            body={row?.body ?? null}
            changed={row?.updated_at ? <When iso={row.updated_at} /> : null}
            stamp={row?.updated_at ?? null}
            editable={editable}
          />
        );
      })}
    </DisclosureGroup>
  );
}
