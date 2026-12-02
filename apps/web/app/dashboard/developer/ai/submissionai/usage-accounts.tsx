"use client";

import { SearchField, Table, TableRow, VStack } from "@ws/ui";
import { useState } from "react";
import { count } from "../../../../../lib/format";
import { When } from "../../../_frame/local-time";
import { type Order, ranked, useOrder } from "../../../_frame/use-order";
import { memberHref } from "../../../organization/members/links";

/** One account that asked, as plain data from the server's read. */
export interface UsageAccount {
  id: string;
  name: string;
  email: string;
  messages: number;
  conversations: number;
  days: number;
  /** When it last asked, ISO. */
  last: string;
}

const LEADS = {
  messages: "descending",
  conversations: "descending",
  days: "descending",
  last: "descending",
} as const;
const OWN: Order<keyof typeof LEADS> = { key: "messages", direction: "descending" };
const BY = {
  messages: (a: UsageAccount) => a.messages,
  conversations: (a: UsageAccount) => a.conversations,
  days: (a: UsageAccount) => a.days,
  last: (a: UsageAccount) => Date.parse(a.last),
};

/**
 * The accounts that asked in the window, every one the read returned: a field finds a name or an
 * email, and the figure headings order them, most questions first as the read gave them. A row
 * opens the member's sheet. The order and the words live in the browser, since the view stands in
 * a layout slot, which cannot read search params, and the read is small enough to hold whole.
 */
export function UsageAccounts({
  accounts,
  footer,
}: {
  accounts: UsageAccount[];
  /** What the list leaves out, where the read was capped. */
  footer?: string | undefined;
}) {
  const [query, setQuery] = useState("");
  const { order, sort } = useOrder(LEADS, OWN);
  const needle = query.trim().toLowerCase();
  const found = needle
    ? accounts.filter(
        (a) => a.name.toLowerCase().includes(needle) || a.email.toLowerCase().includes(needle),
      )
    : accounts;
  const rows = ranked(found, order, BY);
  return (
    <Table
      label="Accounts by questions asked"
      columns={[
        { key: "name", header: "Account", kind: "primary", size: "grow" },
        {
          key: "messages",
          header: "Questions",
          kind: "mono",
          alignment: "trailing",
          sort: sort("messages"),
        },
        {
          key: "conversations",
          header: "Chats",
          kind: "mono",
          alignment: "trailing",
          wide: true,
          sort: sort("conversations"),
        },
        {
          key: "days",
          header: "Days",
          kind: "mono",
          alignment: "trailing",
          wide: true,
          sort: sort("days"),
        },
        {
          key: "last",
          header: "Last asked",
          kind: "mono",
          sort: sort("last"),
        },
      ]}
      toolbar={
        accounts.length > 8 ? (
          <VStack width="sheet" className="w-full">
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder="Find an account"
              aria-label="Find an account by name or email"
            />
          </VStack>
        ) : null
      }
      footer={footer}
      empty="No account matches."
    >
      {rows.map((a) => (
        <TableRow
          key={a.id}
          href={memberHref(a.id)}
          cells={{
            name: a.name,
            messages: count(a.messages),
            conversations: count(a.conversations),
            days: count(a.days),
            last: <When iso={a.last} />,
          }}
        />
      ))}
    </Table>
  );
}
