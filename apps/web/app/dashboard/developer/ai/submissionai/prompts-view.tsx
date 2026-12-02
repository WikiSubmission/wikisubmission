import "server-only";

import { AI_PROMPTS } from "@ws/db/contract";
import { Text, VStack } from "@ws/ui";
import { authClient } from "../../../../../lib/auth/server";
import { When } from "../../../_frame/local-time";
import { PromptEditor } from "./prompt-editor";

/**
 * What SubmissionAI is told, by use: one row each, opening in place to its text. A change reaches
 * the next answers within a minute; an empty prompt is the default the code ships.
 */
export async function PromptsView({ editable }: { editable: boolean }) {
  const db = await authClient();
  const prompts = await db.from("ai_prompts").select("id, body, updated_at");
  if (prompts.error) throw new Error(`ai prompts: ${prompts.error.message}`);
  const rows = new Map((prompts.data ?? []).map((r) => [r.id, r]));
  return (
    <VStack spacing="md">
      <Text width="reading">
        What SubmissionAI is told, by use. A change reaches the next answers within a minute. A
        prompt left empty falls back to the default the code ships. Admins edit them. Each opens in
        place.
      </Text>
      {AI_PROMPTS.map((prompt) => {
        const row = rows.get(prompt.id);
        return (
          <PromptEditor
            key={`${prompt.id}:${row?.updated_at ?? "default"}`}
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
    </VStack>
  );
}
