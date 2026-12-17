"use client";

import { ROLES, type Role } from "@ws/db";
import { MAX_AUDIENCE_PEOPLE } from "@ws/db/contract";
import {
  Button,
  CheckGlyph,
  Chip,
  ChipGroup,
  HStack,
  NamedCell,
  Spacer,
  Table,
  TableRow,
  Text,
  TextButton,
  VStack,
} from "@ws/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { TRY_AGAIN } from "../../../content/errors";
import { roleLabel } from "../../../lib/dashboard/roles";
import { count } from "../../../lib/format";
import { DashboardSearch } from "./dashboard-search";

/** A person an audience may name: who they are, and the role they hold. */
export interface Person {
  id: string;
  name: string;
  email: string | null;
  role: Role;
}

/** A page of people as a tool reads it, or null when the read failed. */
export type ReadPeople<P extends Person> = (
  query: string,
  role: Role | "all",
  offset: number,
) => Promise<{ people: P[]; total: number } | null>;

/** How long typing rests before a read goes to the server. */
const SETTLE_MS = 250;

/**
 * The people an audience may name, in a table: found by name or email, narrowed to a role, or
 * shown as the ones chosen; each row a choice, its check before the name, with the role and what
 * the tool says of them (`columns`, `cells`). Choose all shown, or clear; Show more reads the next
 * page. A read that fails says so, with the way to try again, rather than waiting on rows that
 * never come.
 */
export function PeopleTable<P extends Person>({
  chosen,
  setChosen,
  disabled,
  read,
  columns = [],
  cells,
}: {
  chosen: ReadonlyMap<string, P>;
  setChosen: (next: Map<string, P>) => void;
  disabled: boolean;
  read: ReadPeople<P>;
  columns?: ReadonlyArray<{ key: string; header: string; wide?: boolean }>;
  cells?: (p: P) => Record<string, ReactNode>;
}) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<Role | "all">("all");
  const [onlyChosen, setOnlyChosen] = useState(false);
  const [rows, setRows] = useState<P[]>([]);
  const [total, setTotal] = useState(0);
  const [state, setState] = useState<"reading" | "read" | "failed">("reading");
  const [attempt, setAttempt] = useState(0);
  // Each search takes a ticket; an answer is shown only if no later search was made.
  const ticket = useRef(0);
  const reader = useRef(read);
  reader.current = read;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new attempt is a trigger of its own
  useEffect(() => {
    const mine = ++ticket.current;
    setState("reading");
    const at = setTimeout(() => {
      reader
        .current(query, role, 0)
        .then((page) => {
          if (mine !== ticket.current) return;
          if (!page) return setState("failed");
          setRows(page.people);
          setTotal(page.total);
          setState("read");
        })
        .catch(() => mine === ticket.current && setState("failed"));
    }, SETTLE_MS);
    return () => clearTimeout(at);
  }, [query, role, attempt]);
  const more = () => {
    const mine = ticket.current;
    setState("reading");
    reader
      .current(query, role, rows.length)
      .then((page) => {
        if (mine !== ticket.current) return;
        if (!page) return setState("failed");
        setRows([...rows, ...page.people]);
        setState("read");
      })
      .catch(() => mine === ticket.current && setState("failed"));
  };

  /** A role's chips narrow the people found, and leave the view of those chosen. */
  const narrow = (to: Role | "all") => {
    setOnlyChosen(false);
    setRole(to);
  };
  const shown = onlyChosen ? [...chosen.values()] : rows;
  const toggle = (p: P) => {
    const next = new Map(chosen);
    if (next.has(p.id)) next.delete(p.id);
    else if (next.size < MAX_AUDIENCE_PEOPLE) next.set(p.id, p);
    setChosen(next);
  };
  const chooseShown = () => {
    const next = new Map(chosen);
    for (const p of shown) if (next.size < MAX_AUDIENCE_PEOPLE) next.set(p.id, p);
    setChosen(next);
  };
  const allShownChosen = shown.length > 0 && shown.every((p) => chosen.has(p.id));
  const empty = onlyChosen
    ? "No one chosen yet."
    : state === "reading"
      ? "Reading people."
      : state === "failed"
        ? "People could not be read."
        : query.trim()
          ? "No one by that name or email."
          : "No one holds this role.";

  return (
    <VStack spacing="sm">
      <DashboardSearch
        aria-label="Find people by name or email"
        placeholder="Find by name or email"
        value={query}
        disabled={disabled || onlyChosen}
        onChange={(v) => setQuery(v)}
      />
      <ChipGroup label="Role" scroll>
        <Chip selected={!onlyChosen && role === "all"} onClick={() => narrow("all")}>
          Everyone
        </Chip>
        {ROLES.map((r) => (
          <Chip key={r} selected={!onlyChosen && role === r} onClick={() => narrow(r)}>
            {roleLabel(r)}
          </Chip>
        ))}
        <Chip
          selected={onlyChosen}
          count={count(chosen.size)}
          onClick={() => setOnlyChosen(!onlyChosen)}
        >
          Chosen
        </Chip>
      </ChipGroup>
      <HStack spacing="sm">
        <Text font="subhead" color="secondary">
          {onlyChosen || state !== "read"
            ? `${count(chosen.size)} chosen`
            : `${count(total)} ${total === 1 ? "person" : "people"}${chosen.size ? `, ${count(chosen.size)} chosen` : ""}`}
        </Text>
        <Spacer />
        {state === "failed" && !onlyChosen ? (
          <TextButton font="subhead" onClick={() => setAttempt((n) => n + 1)}>
            {TRY_AGAIN}
          </TextButton>
        ) : null}
        {shown.length && !allShownChosen && !onlyChosen ? (
          <TextButton font="subhead" disabled={disabled} onClick={chooseShown}>
            Choose all shown
          </TextButton>
        ) : null}
        {chosen.size ? (
          <TextButton font="subhead" disabled={disabled} onClick={() => setChosen(new Map())}>
            Clear
          </TextButton>
        ) : null}
      </HStack>
      <Table
        label="People"
        columns={[
          { key: "person", header: "Person" },
          { key: "role", header: "Role", size: "fit", wide: true },
          ...columns.map((c) => ({ ...c, size: "fit" as const })),
        ]}
        empty={empty}
        footer={
          !onlyChosen && state === "read" && rows.length < total ? (
            <Button size="small" onClick={more}>
              Show more
            </Button>
          ) : undefined
        }
      >
        {shown.map((p) => {
          const on = chosen.has(p.id);
          return (
            <TableRow
              key={p.id}
              selected={on}
              disabled={disabled || (!on && chosen.size >= MAX_AUDIENCE_PEOPLE)}
              onSelect={() => toggle(p)}
              cells={{
                person: (
                  <HStack spacing="sm">
                    {/* The check's slot is kept, so a name never moves as it is chosen. */}
                    <span
                      className="flex size-icon-md shrink-0 items-center justify-center"
                      aria-hidden
                    >
                      {on ? <CheckGlyph /> : null}
                    </span>
                    <NamedCell name={p.name}>{p.email ?? "None"}</NamedCell>
                  </HStack>
                ),
                role: roleLabel(p.role),
                ...cells?.(p),
              }}
            />
          );
        })}
      </Table>
    </VStack>
  );
}
