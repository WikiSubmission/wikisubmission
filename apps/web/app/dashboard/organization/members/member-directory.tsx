"use client";

import { atLeast, ROLES, type Role } from "@ws/db";
import {
  Avatar,
  BrandGlyph,
  Chip,
  ChipGroup,
  GlobeGlyph,
  HStack,
  Pill,
  type PillTint,
  SearchField,
  Table,
  TableRow,
  Text,
  TextButton,
  VStack,
} from "@ws/ui";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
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
import { JoinedWith } from "../../_frame/joined-with";
import { When } from "../../_frame/local-time";
import { PermissionPills } from "../../_frame/permission-pills";
import { findMembers } from "./actions";
import { memberHref } from "./links";
import type { MemberPage } from "./reads";

const ROLE_TONE: Record<Role, PillTint> = {
  member: "sage",
  contributor: "sage",
  developer: "indigo",
  admin: "rose",
  board: "warning",
};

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
 * and sortable column headings order them (newest, last seen, by name); chips narrow them to a role,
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
  const chooseRole = (role: Role | "all") => keep("role", role === "all" ? null : role);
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
            <VStack width="sheet" className="min-w-0 flex-1">
              <SearchField
                value={query}
                onChange={setQuery}
                placeholder="Find a member"
                aria-label="Find a member by name or email"
              />
            </VStack>
          </HStack>
          <ChipGroup label="Role" visibleLabel>
            <Chip
              selected={role === "all"}
              aria-pressed={role === "all"}
              count={everyone}
              onClick={() => chooseRole("all")}
            >
              Everyone
            </Chip>
            {[...ROLES].reverse().map((r) => (
              <Chip
                key={r}
                selected={role === r}
                aria-pressed={role === r}
                count={counts[r]}
                onClick={() => chooseRole(r)}
              >
                {label(r)}
              </Chip>
            ))}
          </ChipGroup>
          <ChipGroup label="More filters" visibleLabel>
            {MEMBER_SHOWS.map((s) => (
              <Chip
                key={s.id}
                selected={show === s.id}
                aria-pressed={show === s.id}
                onClick={() => keep("show", show === s.id ? null : s.id)}
              >
                {s.label}
              </Chip>
            ))}
          </ChipGroup>
        </VStack>
      }
      footer={
        <HStack wrap className="justify-between">
          <span aria-live="polite">
            {failed && !rows.length ? null : failed ? (
              <Text as="span" font="caption" color="danger">
                The search did not run. {retry}
              </Text>
            ) : left > 0 ? (
              `${n(rows.length)} of ${n(found?.total ?? 0)} shown, ${n(everyone)} in all`
            ) : (
              `${n(found?.total ?? 0)} of ${n(everyone)} accounts`
            )}
          </span>
          {left > 0 ? (
            <span ref={sentinel} aria-live="polite">
              {pageFailed ? (
                <Text as="span" font="caption" color="danger">
                  Could not load more.{" "}
                  <TextButton font="caption" onClick={more}>
                    {TRY_AGAIN}
                  </TextButton>
                </Text>
              ) : (
                <Text as="span" font="caption">
                  Loading more...
                </Text>
              )}
            </span>
          ) : null}
        </HStack>
      }
      empty={
        failed ? (
          <>The search did not run. {retry}</>
        ) : loading || !found ? (
          "Searching"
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
              <HStack alignment="center">
                <Avatar name={m.name} src={m.avatar} size="small" />
                <span className="flex min-w-0 flex-col items-start py-xs">
                  <HStack spacing="xs" className="min-w-0 max-w-full flex-wrap">
                    {/* A tight line, so a wrapped row of pills sits as close under the name as
                        under one another. */}
                    <span className="min-w-0 truncate leading-tight">
                      {m.name}
                      {m.id === viewerId ? (
                        <Text as="span" font="caption" color="tertiary">
                          {" "}
                          you
                        </Text>
                      ) : null}
                    </span>
                    {atLeast(m.role, "contributor") ? (
                      <Pill size="small" tint={ROLE_TONE[m.role]}>
                        <Text as="span" font="badge" color="primary">
                          {label(m.role)}
                        </Text>
                      </Pill>
                    ) : null}
                    {!atLeast(m.role, "developer") ? (
                      <PermissionPills grants={m.permissions} size="small" />
                    ) : null}
                    {m.community ? (
                      <Pill
                        size="small"
                        tint="amber"
                        className="shrink-0"
                        fullText={`Community: ${m.community}`}
                      >
                        <GlobeGlyph aria-hidden color="primary" className="size-sm" />
                        <span className="sr-only">Community: </span>
                        <Text as="span" font="badge" color="primary" className="truncate">
                          {m.community}
                        </Text>
                      </Pill>
                    ) : null}
                    {m.apps.map((app) => {
                      const name = APP_NAMES[app.platform];
                      return (
                        <Pill
                          key={app.platform}
                          size="small"
                          tint="plum"
                          className="shrink-0"
                          fullText={`${name} ${app.version}`}
                        >
                          <BrandGlyph
                            brand={app.platform === "ios" ? "apple" : "android"}
                            size="text"
                            color="primary"
                          />
                          <span className="sr-only">{name} </span>
                          <Text as="span" font="badge" color="primary" className="truncate">
                            {app.version}
                          </Text>
                        </Pill>
                      );
                    })}
                  </HStack>
                </span>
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
