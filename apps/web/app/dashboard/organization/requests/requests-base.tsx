import { NamedCell, Pill, Table, TableRow, Text, VStack } from "@ws/ui";
import { PERMISSIONS } from "../../../../content/access";
import { plural } from "../../../../lib/format";
import { When } from "../../_frame/local-time";
import { Group } from "../../_frame/tab-page";
import { memberHref } from "../members/links";
import { Decide } from "./decide";
import { suggestionHref } from "./links";
import { DECIDED_PAGE, editRequests, suggestions } from "./reads";
import { newestFirst } from "./request-order";

const STATUS: Record<string, string> = {
  approved: "Approved",
  declined: "Declined",
  withdrawn: "Withdrawn",
  closed: "Closed",
  made: "Change made",
  dismissed: "Dismissed",
};

/** Open requests and suggestions together, followed by their shared decision history. */
export async function RequestsBase() {
  const [requests, suggestionsRead] = await Promise.all([editRequests(), suggestions()]);
  const permissions = requests.map((request) => ({ kind: "permission" as const, request }));
  const suggestionItems = suggestionsRead.map((request) => ({
    kind: "suggestion" as const,
    request,
  }));
  const all = [...permissions, ...suggestionItems];
  const isOpen = (item: (typeof all)[number]) =>
    item.kind === "permission" ? item.request.status === "pending" : item.request.status === "open";
  const open = newestFirst(all.filter(isOpen), (item) => item.request.created_at);
  const history = newestFirst(
    all.filter((item) => !isOpen(item)),
    (item) => item.request.decided_at ?? item.request.created_at,
  );
  const limited =
    requests.filter((r) => r.status !== "pending").length === DECIDED_PAGE ||
    suggestionsRead.filter((r) => r.status !== "open").length === DECIDED_PAGE;
  return (
    <VStack spacing="lg">
      <Group id="open-requests" title="Open" subtitle={plural(open.length, "item", "items")}>
        <Table
          label="Open requests and suggestions"
          columns={[
            { key: "request", header: "Request", name: true, wrap: true },
            { key: "when", header: "Received", kind: "mono", size: "fit", wide: true },
            { key: "action", header: "", kind: "control", size: "fit", alignment: "trailing" },
          ]}
          empty="No open requests or suggestions."
        >
          {open.map((item) => {
            const r = item.request;
            const permission = item.kind === "permission";
            return (
              <TableRow
                key={`${item.kind}-${r.id}`}
                href={permission ? memberHref(r.profile_id) : suggestionHref(r.id)}
                cells={{
                  request: <RequestTitle item={item} />,
                  when: <When iso={r.created_at} />,
                  action:
                    item.kind === "permission" ? (
                      <Decide
                        id={r.id}
                        who={r.person}
                        what={r.title}
                        manages={Boolean(item.request.community)}
                      />
                    ) : null,
                }}
              />
            );
          })}
        </Table>
      </Group>
      {history.length ? (
        <Group
          id="request-history"
          title="History"
          subtitle={limited ? `${history.length}+ items` : plural(history.length, "item", "items")}
        >
          <Table
            label="Request history"
            columns={[
              { key: "request", header: "Request", wrap: true },
              { key: "decision", header: "Decision", kind: "control", size: "fit" },
              { key: "when", header: "When", kind: "mono" },
            ]}
            footer={limited ? `The latest ${DECIDED_PAGE} decisions of each kind` : undefined}
          >
            {history.map((item) => {
              const r = item.request;
              const permission = item.kind === "permission";
              const decision = STATUS[r.status] ?? r.status;
              return (
                <TableRow
                  key={`${item.kind}-${r.id}`}
                  href={permission ? memberHref(r.profile_id) : suggestionHref(r.id)}
                  cells={{
                    request: <RequestTitle item={item} answer={r.answer} />,
                    decision: (
                      <Pill size="small">
                        {r.decided_by ? `${decision} by ${r.decided_by}` : decision}
                      </Pill>
                    ),
                    when: <When iso={r.decided_at ?? r.created_at} />,
                  }}
                />
              );
            })}
          </Table>
        </Group>
      ) : null}
    </VStack>
  );
}

type Item =
  | { kind: "permission"; request: Awaited<ReturnType<typeof editRequests>>[number] }
  | { kind: "suggestion"; request: Awaited<ReturnType<typeof suggestions>>[number] };

/**
 * What a request or a suggestion is, with who sent it beneath and what they said beneath that,
 * then the answer once there is one. A community is managed, anything else edited, in the words
 * the permission pills use.
 */
function RequestTitle({ item, answer }: { item: Item; answer?: string | null }) {
  const r = item.request;
  const title =
    item.kind === "permission"
      ? `Permission to ${PERMISSIONS.verb(Boolean(item.request.community))} ${r.title}`
      : `Suggestion for ${r.title}`;
  const detail = item.kind === "permission" ? item.request.note : item.request.body;
  return (
    <NamedCell name={title}>
      <Text as="span" font="caption">
        {r.person}
      </Text>
      {detail ? (
        <Text as="span" font="caption">
          {detail}
        </Text>
      ) : null}
      {answer ? (
        <Text as="span" font="caption">
          {answer}
        </Text>
      ) : null}
    </NamedCell>
  );
}
