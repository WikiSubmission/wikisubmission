"use client";

import {
  NOTICE_PRIORITIES,
  NOTICE_STATES,
  type NoticePriority,
  type NoticeState,
} from "@ws/db/contract";
import { HStack, Pill, Table, TableRow, Text } from "@ws/ui";
import type { ReactNode } from "react";
import { When } from "../../_frame/local-time";
import { ranked, useOrder } from "../../_frame/use-order";
import { PRIORITIES, WHERE, type Where } from "./fields";
import { noticeHref } from "./links";

/** A notice as the table shows it, taken ready from the server in the order it reads them. */
export interface NoticeLine {
  id: string;
  title: string;
  state: NoticeState;
  priority: NoticePriority;
  where: Where;
  /** Who it is shown to, in words; null for everyone, which draws nothing. */
  to: string | null;
  /** When it starts, as an instant. */
  starts: string;
}

/** The priorities lowest first, so a notice's place in the list is its rank. */
const RANK: readonly string[] = Object.keys(NOTICE_PRIORITIES);

// Both headings lead with the highest priority and the latest start.
const LEADS = { priority: "descending", starts: "descending" } as const;
const BY = {
  priority: (n: NoticeLine) => RANK.indexOf(n.priority),
  starts: (n: NoticeLine) => Date.parse(n.starts),
};

/**
 * The notices as one table, in the order the server read them (newest created first) until a
 * heading orders them by priority or start; equal rows keep that order. No heading is marked at
 * first, since no column is the creation date. A row opens the notice's sheet. Beside the title
 * stand only the marks that tell a notice apart: its state while it is not showing, where it shows
 * when that is one place, and who it is for when that is not everyone. Priority marks only a high
 * or a low one. The audience clips to the room there is and says all of itself on hover.
 */
export function SortedNotices({
  rows,
  footer,
  add,
}: {
  rows: NoticeLine[];
  footer: string | null;
  add: ReactNode;
}) {
  const { order, sort } = useOrder(LEADS);
  const shown = ranked(rows, order, BY);
  return (
    <Table
      label="Alerts"
      columns={[
        { key: "title", header: "Alert" },
        { key: "priority", header: "Priority", size: "fit", sort: sort("priority") },
        {
          key: "when",
          header: "Starts",
          kind: "mono",
          size: "fit",
          wide: true,
          sort: sort("starts"),
        },
      ]}
      footer={footer}
      empty="No alerts yet. An alert is a strip atop the site, a card on the account, or a line under Notices."
      emptyAction={add}
    >
      {shown.map((n) => {
        const label = PRIORITIES.find((p) => p.value === n.priority)?.label ?? n.priority;
        return (
          <TableRow
            key={n.id}
            href={noticeHref(n.id)}
            cells={{
              title: (
                <HStack spacing="xs" wrap className="min-w-0 max-w-full py-xs">
                  <span className="min-w-0 truncate">{n.title}</span>
                  {n.state === "shown" ? null : (
                    <Pill size="small" className="shrink-0">
                      <Text as="span" font="badge" color="secondary">
                        {NOTICE_STATES[n.state]}
                      </Text>
                    </Pill>
                  )}
                  {n.where === "all" ? null : (
                    <Pill size="small" className="shrink-0" fullText={`${WHERE[n.where]} only`}>
                      <Text as="span" font="badge" color="secondary">
                        {WHERE[n.where]}
                      </Text>
                    </Pill>
                  )}
                  {n.to ? (
                    <Pill size="small" tint="sage" className="shrink-0" fullText={`For: ${n.to}`}>
                      <Text as="span" font="badge" color="primary" className="truncate">
                        {n.to}
                      </Text>
                    </Pill>
                  ) : null}
                </HStack>
              ),
              priority:
                n.priority === "high" ? (
                  <Pill size="small" tint="warning">
                    <Text as="span" font="badge" color="primary">
                      {label}
                    </Text>
                  </Pill>
                ) : n.priority === "low" ? (
                  <Pill size="small">
                    <Text as="span" font="badge" color="secondary">
                      {label}
                    </Text>
                  </Pill>
                ) : null,
              when: <When iso={n.starts} />,
            }}
          />
        );
      })}
    </Table>
  );
}
