import {
  Card,
  CheckGlyph,
  focusRing,
  HStack,
  List,
  Pill,
  Table,
  TableRow,
  Text,
  VStack,
} from "@ws/ui";
import Link from "next/link";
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
    <VStack spacing="xl">
      <Group id="open-requests" title="Open" mark={<Pill size="small">{open.length}</Pill>}>
        {open.length ? (
          <Table
            label="Open requests and suggestions"
            columns={[
              { key: "request", header: "Request", name: true, wrap: true },
              { key: "when", header: "Received", kind: "mono", size: "fit", wide: true },
              { key: "action", header: "", kind: "control", size: "fit", alignment: "trailing" },
            ]}
          >
            {open.map((item) => {
              const r = item.request;
              const permission = item.kind === "permission";
              const detail = item.kind === "permission" ? item.request.note : item.request.body;
              return (
                <TableRow
                  key={`${item.kind}-${r.id}`}
                  href={permission ? memberHref(r.profile_id) : suggestionHref(r.id)}
                  cells={{
                    request: (
                      <RequestTitle
                        title={
                          permission ? `Permission to edit ${r.title}` : `Suggestion for ${r.title}`
                        }
                        person={r.person}
                        detail={detail}
                      />
                    ),
                    when: <When iso={r.created_at} />,
                    action: permission ? <Decide id={r.id} who={r.person} what={r.title} /> : null,
                  }}
                />
              );
            })}
          </Table>
        ) : (
          <Card>
            <HStack spacing="sm">
              <CheckGlyph color="success" aria-hidden />
              <Text font="subhead">No open requests or suggestions.</Text>
            </HStack>
          </Card>
        )}
      </Group>
      {history.length ? (
        <Group
          id="request-history"
          title="History"
          mark={
            <Pill size="small">
              {history.length}
              {limited ? "+" : ""}
            </Pill>
          }
        >
          <List as="ul" aria-label="Request history">
            {history.map((item) => {
              const r = item.request;
              const permission = item.kind === "permission";
              const decision = STATUS[r.status] ?? r.status;
              const detail = item.kind === "permission" ? item.request.note : item.request.body;
              return (
                <li key={`${item.kind}-${r.id}`}>
                  <Link
                    href={permission ? memberHref(r.profile_id) : suggestionHref(r.id)}
                    className={`flex min-w-0 flex-wrap items-start justify-between gap-sm px-md py-sm hover:bg-hover ${focusRing}`}
                  >
                    <VStack spacing="xs" className="min-w-0 flex-1">
                      <Text as="span" font="label-sm" className="break-words">
                        {permission ? `Permission to edit ${r.title}` : `Suggestion for ${r.title}`}
                      </Text>
                      <Text as="span" font="caption" className="break-words">
                        {r.person}
                        {detail ? `: ${detail}` : ""}
                      </Text>
                      {r.answer ? (
                        <Text as="span" font="caption" className="break-words">
                          {r.answer}
                        </Text>
                      ) : null}
                    </VStack>
                    <VStack spacing="xs" className="items-end">
                      <Pill
                        size="small"
                        tone={r.status === "approved" || r.status === "made" ? "success" : "quiet"}
                      >
                        {r.decided_by ? `${decision} by ${r.decided_by}` : decision}
                      </Pill>
                      <Text as="span" font="caption">
                        {r.decided_at ? (
                          <When iso={r.decided_at} />
                        ) : (
                          <>
                            Received <When iso={r.created_at} />
                          </>
                        )}
                      </Text>
                    </VStack>
                  </Link>
                </li>
              );
            })}
          </List>
          {limited ? (
            <Text font="caption">The latest {DECIDED_PAGE} decisions of each kind</Text>
          ) : null}
        </Group>
      ) : null}
    </VStack>
  );
}

function RequestTitle({
  title,
  person,
  detail,
}: {
  title: string;
  person: string;
  detail?: string | null;
}) {
  return (
    <VStack spacing="xs" className="min-w-0 py-xs">
      <Text as="span" font="label-sm" className="break-words">
        {title}
      </Text>
      <Text as="span" font="caption" className="break-words">
        {person}
        {detail ? `: ${detail}` : ""}
      </Text>
    </VStack>
  );
}
