import { EmptyState, Pill, Table, TableRow, VStack } from "@ws/ui";
import { requireTool, toolMeta } from "../../../_frame/access";
import { When } from "../../../_frame/local-time";
import { Group } from "../../../_frame/tab-page";
import { ReadFailed } from "../read-failed";
import { type ClaudeKey, claudeKeys, type OpenAiKey, openAiKeys, spendConfigured } from "../spend";
import { UsageSection } from "../usage-section";

export const metadata = toolMeta("external");

/** A key's status as the provider names it ("inactive"), in sentence case; active is the norm and goes unmarked. */
const statusLabel = (status: string) => status.charAt(0).toUpperCase() + status.slice(1);

/** A read of a provider's keys that fails leaves a line, not a broken page. */
async function keysOf<T>(read: () => Promise<T[]>, maker: string): Promise<T[] | string> {
  try {
    return await read();
  } catch (error) {
    console.error(`${maker} keys:`, error);
    return `The keys could not be read from ${maker} just now.`;
  }
}

/**
 * The providers in full, where the web service holds their admin keys: for each, the bill as the
 * overview shows it, then each day of the last month as a table, then the organization's API
 * keys, so a key that should be gone, or one in use that no one remembers, is seen. Anthropic
 * lists a key's status and hint; OpenAI lists each project's keys with when each was last used.
 * Nothing here is changed from the dashboard: a key is made or revoked in the provider's console.
 */
export default async function External() {
  await requireTool("external");
  const claude = spendConfigured("claude");
  const openai = spendConfigured("openai");
  const [claudeKeyList, openAiKeyList] = await Promise.all([
    claude ? keysOf<ClaudeKey>(claudeKeys, "Anthropic") : [],
    openai ? keysOf<OpenAiKey>(openAiKeys, "OpenAI") : [],
  ]);
  if (!claude && !openai) return <EmptyState>No provider's admin key is set.</EmptyState>;
  return (
    <VStack spacing="lg">
      {claude ? (
        <Group id="claude" title="Anthropic">
          <VStack spacing="md">
            <UsageSection provider="claude" detail />
            {typeof claudeKeyList === "string" ? (
              <ReadFailed>{claudeKeyList}</ReadFailed>
            ) : (
              <Table
                label="Anthropic API keys"
                columns={[
                  { key: "name", header: "Key" },
                  { key: "hint", header: "Hint", kind: "mono", wide: true },
                  { key: "status", header: "Status", size: "fit" },
                  { key: "created", header: "Created", kind: "mono", wide: true },
                ]}
                footer="Every key of the organization. A key is made or revoked in the Anthropic console."
                empty="No API keys listed."
              >
                {claudeKeyList.map((k) => (
                  <TableRow
                    key={k.id}
                    cells={{
                      name: k.name,
                      hint: k.partial_key_hint ?? "",
                      status:
                        k.status === "active" ? null : (
                          <Pill size="small">{statusLabel(k.status)}</Pill>
                        ),
                      created: <When iso={k.created_at} date />,
                    }}
                  />
                ))}
              </Table>
            )}
          </VStack>
        </Group>
      ) : null}
      {openai ? (
        <Group id="openai" title="OpenAI">
          <VStack spacing="md">
            <UsageSection provider="openai" detail />
            {typeof openAiKeyList === "string" ? (
              <ReadFailed>{openAiKeyList}</ReadFailed>
            ) : (
              <Table
                label="OpenAI API keys"
                columns={[
                  { key: "name", header: "Key" },
                  { key: "project", header: "Project", size: "flex", wide: true },
                  { key: "hint", header: "Hint", kind: "mono", wide: true },
                  { key: "used", header: "Last used", kind: "mono" },
                ]}
                footer="Every project's keys. A key is made or revoked in the OpenAI platform."
                empty="No API keys listed."
              >
                {openAiKeyList.map((k) => (
                  <TableRow
                    key={k.id}
                    cells={{
                      name: k.name ?? k.id,
                      project: k.project,
                      hint: k.redacted_value,
                      used: (
                        <When
                          iso={
                            k.last_used_at ? new Date(k.last_used_at * 1000).toISOString() : null
                          }
                        />
                      ),
                    }}
                  />
                ))}
              </Table>
            )}
          </VStack>
        </Group>
      ) : null}
    </VStack>
  );
}
