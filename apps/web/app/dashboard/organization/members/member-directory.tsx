"use client";

import { atLeast, ROLES, type Role } from "@ws/db";
import {
  Avatar,
  BrandGlyph,
  GlobeGlyph,
  HStack,
  NamedCell,
  Pill,
  Select,
  Table,
  TableRow,
  Text,
  TextButton,
  ThinkingStar,
  VStack,
} from "@ws/ui";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Failure } from "../../../../components/failure";
import { TRY_AGAIN } from "../../../../content/errors";
import { APP_NAMES } from "../../../../lib/dashboard/app-versions";
import {
  isMemberShow,
  isMemberSort,
  MEMBER_SHOWS,
  MEMBER_SORTS,
  type MemberShow,
  type MemberSort,
} from "../../../../lib/dashboard/profiles";
import { roleLabel as label } from "../../../../lib/dashboard/roles";
import { count as n } from "../../../../lib/format";
import { DashboardSearch } from "../../_frame/dashboard-search";
import { JoinedWith } from "../../_frame/joined-with";
import { When } from "../../_frame/local-time";
import { PermissionPills } from "../../_frame/permission-pills";
import { findMembers } from "./actions";
import { memberHref } from "./links";
import type { MemberPage } from "./reads";

/** How long typing rests before the search goes to the server. */
const SETTLE_MS = 250;

/** One search of the directory: what was typed, the role, what it is narrowed to and its order. */
interface Search {
  needle: string;
  role: Role | "all";
  show: MemberShow | null;
  sort: MemberSort;
}

/**
 * Everyone with an account, a page at a time from the server: the field finds a name or an email
 * and sortable column headings order them (newest, last seen, by name); filters narrow them to a role,
 * each with how many hold it, and to the accounts with permissions, the ones new this week or the
 * ones whose devices take no notifications. The table lists the matches with their role, which
 * carries what they edit beyond it in the same field, their community and when each was last seen, so the list is read without opening anyone; a row opens the member's
 * sheet, where a member is changed; the table itself only shows. The role, the narrowing and the
 * order are kept in the address. `first` is the unnarrowed first page; a fresh one (after a save)
 * reads the current search again.
 */
export function MemberDirectory({
  first,
  counts,
  viewerId,
}: {
  first: MemberPage;
  counts: Record<Role, number>;
  viewerId: string;
}) {
  const path = usePathname();
  const params = useSearchParams();
  const role = ROLES.find((role) => role === params.get("role")) ?? "all";
  const asked = params.get("show");
  const show = isMemberShow(asked) ? asked : null;
  const order = params.get("sort");
  const sort = isMemberSort(order) ? order : MEMBER_SORTS[0].id;
  // A choice is kept in the address, left out where it is the default.
  const keep = (key: string, value: string | null) => {
    const url = new URL(window.location.href);
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
  };

  // The unnarrowed first page, which the layout already read.
  const plain = role === "all" && !show && sort === MEMBER_SORTS[0].id;
  const [query, setQuery] = useState("");
  const needle = query.trim();
  // An address that names a role opens on no rows rather than on everyone's first page, which
  // would show until that role's page arrives.
  const [found, setFound] = useState<MemberPage | null>(() => (plain ? first : null));
  const [failed, setFailed] = useState(false);
  // Bumped by Try again, so the same search is asked for once more.
  const [attempt, setAttempt] = useState(0);
  const [loading, start] = useTransition();
  const [paging, setPaging] = useState(false);
  const [pageFailed, setPageFailed] = useState(false);
  const sentinel = useRef<HTMLSpanElement>(null);
  const pagingNow = useRef(false);
  const cache = useRef(new Map<string, MemberPage>());
  const cacheSource = useRef(first);
  // Each search takes a ticket; an answer is shown only if no later search was made.
  const ticket = useRef(0);
  // The next page continues the search the visible rows answer, not a newer search settling.
  const shownFor = useRef<Search>({ needle: "", role: "all", show: null, sort: "joined" });

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new attempt is a trigger of its own
  useEffect(() => {
    const mine = ++ticket.current;
    if (cacheSource.current !== first) {
      cache.current.clear();
      cacheSource.current = first;
    }
    setFailed(false);
    setPageFailed(false);
    const search: Search = { needle, role, show, sort };
    const key = JSON.stringify(search);
    const cached = cache.current.get(key);
    if (cached) {
      shownFor.current = search;
      setFound(cached);
      return;
    }
    if (plain && !needle) {
      shownFor.current = search;
      setFound(first);
      return;
    }
    const timer = window.setTimeout(
      () =>
        start(async () => {
          try {
            const page = await findMembers(needle, role, show, sort, 0);
            if (ticket.current !== mine) return;
            shownFor.current = search;
            if (cache.current.size >= 20)
              cache.current.delete(cache.current.keys().next().value ?? "");
            cache.current.set(key, page);
            setFound(page);
          } catch {
            // The rows of the search before are not this one's: they go, and the list's own
            // place says the search did not run, where the eye already is.
            if (ticket.current === mine) {
              setFound(null);
              setFailed(true);
            }
          }
        }),
      needle ? SETTLE_MS : 0,
    );
    return () => window.clearTimeout(timer);
  }, [needle, role, show, sort, plain, first, attempt]);

  const rows = found?.members ?? [];
  const left = (found?.total ?? 0) - rows.length;
  const more = useCallback(() => {
    const search = shownFor.current;
    if (
      pagingNow.current ||
      loading ||
      failed ||
      !found ||
      left <= 0 ||
      search.needle !== needle ||
      search.role !== role ||
      search.show !== show ||
      search.sort !== sort
    )
      return;
    pagingNow.current = true;
    setPaging(true);
    setPageFailed(false);
    const mine = ticket.current;
    const offset = found.members.length;
    start(async () => {
      try {
        const page = await findMembers(
          search.needle,
          search.role,
          search.show,
          search.sort,
          offset,
        );
        if (shownFor.current !== search || ticket.current !== mine) return;
        setFound((prior) => {
          if (!prior || prior.members.length !== offset) return prior;
          const updated = {
            members: [...prior.members, ...page.members],
            total: page.members.length ? page.total : prior.members.length,
          };
          cache.current.set(JSON.stringify(search), updated);
          return updated;
        });
      } catch {
        if (shownFor.current === search && ticket.current === mine) setPageFailed(true);
      } finally {
        pagingNow.current = false;
        setPaging(false);
      }
    });
  }, [found, left, loading, failed, needle, role, show, sort]);

  useEffect(() => {
    const node = sentinel.current;
    if (!node || pageFailed || paging || loading || failed) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) more();
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [more, pageFailed, paging, loading, failed]);

  const everyone = ROLES.reduce((sum, r) => sum + counts[r], 0);
  const retry = (
    <TextButton font="caption" onClick={() => setAttempt((a) => a + 1)}>
      {TRY_AGAIN}
    </TextButton>
  );
  return (
    <Table
      label="Members"
      columns={[
        {
          key: "member",
          header: "Member",
          // The pills beneath a name wrap onto another line rather than being cut short.
          wrap: true,
          sort: {
            ...(sort === "name"
              ? { direction: "ascending" as const }
              : sort === "name-desc"
                ? { direction: "descending" as const }
                : {}),
            onSelect: () => keep("sort", sort === "name" ? "name-desc" : "name"),
          },
        },
        { key: "email", header: "Email", size: "flex", wide: true },
        {
          key: "seen",
          header: "Last seen",
          kind: "mono",
          sort: {
            ...(sort === "seen"
              ? { direction: "descending" as const }
              : sort === "seen-asc"
                ? { direction: "ascending" as const }
                : {}),
            onSelect: () => keep("sort", sort === "seen" ? "seen-asc" : "seen"),
          },
        },
        {
          key: "joined",
          header: "Joined",
          kind: "mono",
          wide: true,
          sort: {
            ...(sort === "joined"
              ? { direction: "descending" as const }
              : sort === "joined-asc"
                ? { direction: "ascending" as const }
                : {}),
            onSelect: () => keep("sort", sort === "joined" ? "joined-asc" : null),
          },
        },
      ]}
      toolbar={
        <VStack className="w-full">
          <HStack className="w-full">
            <DashboardSearch
              value={query}
              onChange={setQuery}
              placeholder="Find by name or email"
              aria-label="Find a member by name or email"
            />
          </HStack>
          <HStack wrap spacing="sm">
            <Select
              aria-label="Role"
              value={role === "all" ? "" : role}
              onChange={(event) => keep("role", event.currentTarget.value || null)}
            >
              <option value="">All roles ({n(everyone)})</option>
              {[...ROLES].reverse().map((r) => (
                <option key={r} value={r}>
                  {label(r)} ({n(counts[r])})
                </option>
              ))}
            </Select>
            <Select
              aria-label="Show members"
              value={show ?? ""}
              onChange={(event) => keep("show", event.currentTarget.value || null)}
            >
              <option value="">All members</option>
              {MEMBER_SHOWS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </Select>
            {role !== "all" || show ? (
              <TextButton
                onClick={() => {
                  const url = new URL(window.location.href);
                  url.searchParams.delete("role");
                  url.searchParams.delete("show");
                  window.history.replaceState(null, "", url);
                }}
              >
                Clear filters
              </TextButton>
            ) : null}
          </HStack>
        </VStack>
      }
      footer={
        <HStack wrap className="justify-between">
          <span aria-live="polite">{`${n(rows.length)} of ${n(found?.total ?? 0)}`}</span>
          {left > 0 ? (
            <span ref={sentinel} className="flex items-center">
              {/* Why the next page did not come is a toast; the way to ask again stays here. */}
              <Failure why={pageFailed ? "Could not load more." : null} />
              {pageFailed ? (
                <TextButton font="caption" onClick={more}>
                  {TRY_AGAIN}
                </TextButton>
              ) : (
                <ThinkingStar />
              )}
            </span>
          ) : null}
        </HStack>
      }
      empty={
        failed ? (
          <>The search did not run. {retry}</>
        ) : loading || !found ? (
          <ThinkingStar />
        ) : (
          "No one matches."
        )
      }
    >
      {rows.map((m) => (
        <TableRow
          key={m.id}
          // The search stays in the address while the sheet is open, so closing returns to it.
          href={`${memberHref(m.id)}${params.size ? `?${params}` : ""}`}
          selected={path === memberHref(m.id)}
          cells={{
            member: (
              <HStack alignment="center" className="py-xs">
                <Avatar name={m.name} src={m.avatar} size="small" />
                <NamedCell
                  name={
                    <>
                      {m.name}
                      {m.id === viewerId ? (
                        <Text as="span" font="caption" color="tertiary">
                          {" "}
                          you
                        </Text>
                      ) : null}
                    </>
                  }
                >
                  <HStack spacing="xs" wrap>
                    {atLeast(m.role, "contributor") ? (
                      <Pill size="small">
                        <Text as="span" font="badge" color="primary">
                          {label(m.role)}
                        </Text>
                      </Pill>
                    ) : null}
                    {!atLeast(m.role, "developer") ? (
                      <PermissionPills grants={m.permissions} size="small" />
                    ) : null}
                    {m.community ? (
                      <Pill size="small" fullText={`Community: ${m.community}`}>
                        <GlobeGlyph aria-hidden color="primary" className="size-sm" />
                        <span className="sr-only">Community: </span>
                        <Text as="span" font="badge" color="primary" className="min-w-0 truncate">
                          {m.community}
                        </Text>
                      </Pill>
                    ) : null}
                    {m.apps.map((app) => {
                      const name = APP_NAMES[app.platform];
                      return (
                        <Pill key={app.platform} size="small" fullText={`${name} ${app.version}`}>
                          <BrandGlyph
                            brand={app.platform === "ios" ? "apple" : "android"}
                            size="text"
                            color="primary"
                          />
                          <span className="sr-only">{name} </span>
                          <Text as="span" font="badge" color="primary">
                            {app.version}
                          </Text>
                        </Pill>
                      );
                    })}
                  </HStack>
                </NamedCell>
              </HStack>
            ),
            email: m.email ?? "",
            seen: <When iso={m.seenAt} empty="Never" />,
            joined: <JoinedWith since={m.created_at} providers={m.providers} />,
          }}
        />
      ))}
    </Table>
  );
}
