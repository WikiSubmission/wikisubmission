import "server-only";

import { atLeast, LIBRARY_GAPS, type LibraryGap, libraryCounts, libraryGapCounts } from "@ws/db";
import type { Bar } from "@ws/ui";
import { PERMISSIONS } from "../../../content/access";
import { authClient, type Viewer } from "../../../lib/auth/server";
import { communityAreas } from "../../../lib/communities";
import { areaOrder, areaTitle } from "../../../lib/communities/areas";
import { APP_ACTIVITY_LABEL, appActivity } from "../../../lib/dashboard/app-activity";
import { deliveryOutcomes } from "../../../lib/dashboard/delivery-outcomes";
import { quiet, running, stopped } from "../../../lib/dashboard/index-runs";
import {
  type DashboardGroupId,
  opens,
  type TabId,
  tabById,
  toolById,
} from "../../../lib/dashboard/tools";
import { count, dayOf, plural } from "../../../lib/format";
import { languageProgress } from "../contributor/quran/reads";
import { indexingHref } from "../developer/ai/links";
import { indexRuns, librarySources } from "../developer/ai/reads";
import { notificationIssues } from "../developer/notifications/issues";
import { sentByDay } from "../developer/notifications/reads";
import { waiting } from "../organization/requests/reads";
import { agoWords } from "./when";

/** One thing that needs someone, in words, opening where it is seen to. */
export interface Need {
  id: string;
  /** Its place in the list, which is always read in one order: people first, then the services. */
  rank: number;
  /** The work group and the section it belongs to, so a group's overview lists its own. */
  group: DashboardGroupId;
  tab: TabId;
  /** The section it belongs to, as the sidebar names it. */
  where: string;
  words: string;
  href?: string | undefined;
}

/**
 * What a section has been doing or where it stands, as one figure over a small chart: the one
 * number to take from it, what the number counts, and its bars, a day or a part each.
 */
export interface Insight {
  /** What the bars are, for a reader who cannot see them: "Accounts made on each of the last 30 days". */
  label: string;
  /** The figure the section leads with: "12". */
  value: string;
  /** What the figure counts, and what stands beside it: "38 joined in 30 days". */
  note: string;
  bars: Bar[];
  baseline?: number;
  latest?: string;
  recent?: { id: string; title: string; detail: string }[];
}

/** What the Overview says: what needs someone, and what each section has been doing. */
export interface OverviewState {
  needs: Need[];
  insights: Partial<Record<TabId, Insight>>;
}

/** How far back a section's activity is drawn. */
const DAYS = 30;

/**
 * A read for the Overview: null where it fails, with the reason in the log. The front door says
 * what it can and never falls over because one section's read did.
 */
async function read<T>(what: string, from: () => Promise<T>): Promise<T | null> {
  try {
    return await from();
  } catch (error) {
    console.error(`overview, ${what}: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

/** The last `days` days by UTC, oldest first, each with how many of `moments` fell on it. */
function byDay(moments: ReadonlyArray<string | null>, days: number, now = new Date()) {
  const out = Array.from({ length: days }, (_, i) => ({
    date: new Date(now.getTime() - (days - 1 - i) * 86400_000).toISOString().slice(0, 10),
    n: 0,
  }));
  const at = new Map(out.map((d) => [d.date, d]));
  for (const moment of moments) {
    const day = moment ? at.get(moment.slice(0, 10)) : undefined;
    if (day) day.n++;
  }
  return out;
}

/** A day's bar: its count in words, the accent where anything happened that day. */
const dayBar = (date: string, n: number, one: string, many: string): Bar => ({
  key: date,
  value: n,
  text: plural(n, one, many),
  label: dayOf(date),
  tone: n > 0 ? "accent" : "quiet",
});

/** When each row of a table was made, in the last `days` days, and how many rows it holds in all. */
async function made(table: "profiles" | "music_tracks" | "library_works", days: number) {
  const db = await authClient();
  const since = new Date(Date.now() - (days - 1) * 86400_000).toISOString().slice(0, 10);
  const [all, moments] = await Promise.all([
    db.from(table).select("id", { count: "exact", head: true }),
    (async () => {
      const dates: string[] = [];
      for (let from = 0; ; from += 1000) {
        const page = await db
          .from(table)
          .select("created_at")
          .gte("created_at", `${since}T00:00:00Z`)
          .order("created_at")
          .order("id")
          .range(from, from + 999);
        if (page.error) throw new Error(page.error.message);
        dates.push(...(page.data ?? []).map((row) => row.created_at));
        if (!page.data || page.data.length < 1000) return dates;
      }
    })(),
  ]);
  if (all.error) throw new Error(all.error.message);
  return { moments, total: all.count ?? 0 };
}

/**
 * The dashboard at a glance, for whoever is reading it: only the sections their role opens are
 * read, each on its own, all at once. What needs someone is derived each time, so nothing is
 * dismissed and a thing leaves the list when it is seen to. A section's insight is what it has
 * been doing lately or what it still lacks, never a bare total: every member with who joined each
 * day, what was sent and asked each day, how far each language has come, what the Library's works
 * are missing, where the communities are.
 */
export async function overviewState(viewer: Viewer): Promise<OverviewState> {
  const needs: Need[] = [];
  const insights: Partial<Record<TabId, Insight>> = {};
  const sees = (tab: TabId) => opens(viewer, tabById(tab));
  const title = (tab: TabId) => tabById(tab).title;
  const developer = atLeast(viewer.role, "developer");

  await Promise.all([
    // Members: who joined each day, and the requests and suggestions that wait on a decision.
    developer &&
      read("members", async () => {
        const [{ moments, total }, open] = await Promise.all([made("profiles", DAYS), waiting()]);
        const days = byDay(moments, DAYS);
        const joined = days.reduce((sum, d) => sum + d.n, 0);
        insights.members = {
          label: `Accounts made on each of the last ${DAYS} days`,
          // Every account there is leads; the month's joining stands beside it and in the bars.
          value: count(total),
          note: `${count(joined)} joined in ${DAYS} days`,
          baseline: Math.max(0, total - joined),
          bars: days.map((d) => dayBar(d.date, d.n, "account", "accounts")),
        };
        const href = toolById("requests").href;
        if (open.requests)
          needs.push({
            id: "requests",
            group: "people",
            tab: "requests",
            rank: 0,
            where: PERMISSIONS.requests,
            words: `${count(open.requests)} waiting`,
            href,
          });
        if (open.suggestions)
          needs.push({
            id: "suggestions",
            group: "people",
            tab: "requests",
            rank: 1,
            where: "Suggestions",
            words: `${count(open.suggestions)} waiting`,
            href: href,
          });
      }),
    sees("app-activity") &&
      read("app activity", async () => {
        const db = await authClient();
        const { data, error } = await db.rpc("app_activity");
        if (error) throw new Error(error.message);
        const { bars, today } = appActivity(data);
        if (!today) return;
        insights["app-activity"] = {
          label: APP_ACTIVITY_LABEL,
          value: count(today.signed_in + today.signed_out),
          note: `Active today (UTC), ${count(today.signed_out)} signed out, ${count(today.signed_in)} signed in`,
          bars,
        };
      }),
    // Communities: where the places are, an area a bar.
    sees("communities") &&
      read("communities", async () => {
        const db = await authClient();
        const [places, areas] = await Promise.all([
          db.from("communities").select("id, area, published"),
          communityAreas(),
        ]);
        if (places.error) throw new Error(places.error.message);
        const rows = places.data ?? [];
        const hidden = rows.filter((c) => !c.published).length;
        insights.communities = {
          label: "Places in each area of the world",
          value: count(rows.length),
          note: [
            rows.length === 1 ? "Place" : "Places",
            hidden ? `${count(hidden)} not public` : "",
          ]
            .filter(Boolean)
            .join(", "),
          bars: areaOrder(areas)
            .map((area) => ({ area, held: rows.filter((c) => c.area === area) }))
            .filter((g) => g.held.length)
            .map((g) => ({
              key: g.area || "elsewhere",
              value: g.held.length,
              text: plural(g.held.length, "place", "places"),
              label: areaTitle(g.area, areas),
              tone: "accent" as const,
            })),
        };
      }),
    // The Library: what its works still lack, a gap a bar, and what was added lately.
    sees("library") &&
      read("library", async () => {
        const db = await authClient();
        const [shelves, gaps, { moments }, latest] = await Promise.all([
          libraryCounts(db),
          libraryGapCounts(db),
          made("library_works", DAYS),
          db
            .from("library_works")
            .select("title, updated_at")
            .order("updated_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);
        if (latest.error) console.error(`overview, latest library work: ${latest.error.message}`);
        const works = Object.values(shelves).reduce((sum, n) => sum + n, 0);
        insights.library = {
          label: "Works that lack each thing",
          ...(latest.data
            ? { latest: `Updated ${agoWords(latest.data.updated_at)}: ${latest.data.title}` }
            : {}),
          value: count(works),
          note: `${works === 1 ? "Work" : "Works"}, ${count(moments.length)} added in ${DAYS} days`,
          // A work not in AI is a choice, not something missing, so it is not counted here.
          bars: (Object.keys(LIBRARY_GAPS) as LibraryGap[])
            .filter((gap) => gap !== "ai")
            .map((gap) => ({
              key: gap,
              value: gaps.total[gap],
              text: plural(gaps.total[gap], "work", "works"),
              label: LIBRARY_GAPS[gap],
              tone: gaps.total[gap] > 0 ? "accent" : "quiet",
            })),
        };
      }),
    // The Quran: how far each language has come against English, a language a bar.
    sees("quran") &&
      read("quran", async () => {
        const db = await authClient();
        const [{ whole, languages }, reciters, latest] = await Promise.all([
          languageProgress(),
          db.from("quran_reciters").select("id", { count: "exact", head: true }),
          developer
            ? db
                .from("content_changes")
                .select("changed_at")
                .in("table_name", [
                  "quran_verses",
                  "quran_subtitles",
                  "quran_footnotes",
                  "quran_chapters",
                ])
                .order("changed_at", { ascending: false })
                .limit(1)
                .maybeSingle()
            : Promise.resolve(null),
        ]);
        if (latest?.error) console.error(`overview, latest Quran edit: ${latest.error.message}`);
        if (reciters.error) throw new Error(reciters.error.message);
        insights.quran = {
          label: "Quran collection",
          ...(latest?.data
            ? { latest: `Text last edited ${agoWords(latest.data.changed_at)}` }
            : {}),
          value: count(languages.length),
          note: languages.length === 1 ? "Language" : "Languages",
          bars: [
            { key: "verses", label: "Verses", value: whole.verses, text: count(whole.verses) },
            { key: "titles", label: "Sura titles", value: whole.titles, text: count(whole.titles) },
            {
              key: "footnotes",
              label: "Footnotes",
              value: whole.footnotes,
              text: count(whole.footnotes),
            },
            {
              key: "reciters",
              label: "Recitations",
              value: reciters.count ?? 0,
              text: count(reciters.count ?? 0),
            },
          ],
        };
      }),
    // Music: tracks added each day, and how many listeners do not hear yet.
    sees("music") &&
      read("music", async () => {
        const db = await authClient();
        const [{ moments, total }, hidden, recent] = await Promise.all([
          made("music_tracks", DAYS),
          db
            .from("music_tracks")
            .select("id", { count: "exact", head: true })
            .eq("published", false),
          db
            .from("music_tracks")
            .select("id, title, created_at, published")
            .order("created_at", { ascending: false })
            .limit(3),
        ]);
        if (hidden.error) throw new Error(hidden.error.message);
        if (recent.error) throw new Error(recent.error.message);
        insights.music = {
          label: `Tracks added on each of the last ${DAYS} days`,
          value: count(total),
          note: [
            total === 1 ? "Track" : "Tracks",
            `${count(moments.length)} added in ${DAYS} days`,
            hidden.count ? `${count(hidden.count)} not public` : "",
          ]
            .filter(Boolean)
            .join(", "),
          bars: [],
          recent: (recent.data ?? []).map((track) => ({
            id: track.id,
            title: track.title,
            detail: `${dayOf(track.created_at.slice(0, 10))}${track.published ? "" : ", not public"}`,
          })),
        };
      }),
    // AI: answers each day, and whether the indexer is keeping the library read.
    sees("ai") &&
      read("ai", async () => {
        const db = await authClient();
        const [usage, sources, [last]] = await Promise.all([
          db.rpc("ai_usage_days", { p_days: DAYS }),
          librarySources(),
          indexRuns(1),
        ]);
        if (usage.error) throw new Error(usage.error.message);
        const series = usage.data ?? [];
        const answers = series.reduce((sum, d) => sum + d.answers, 0);
        const today = series.at(-1)?.answers ?? 0;
        const ended = last?.finished_at ?? last?.started_at ?? null;
        insights.ai = {
          label: `Answers on each of the last ${DAYS} days`,
          value: count(today),
          note: [
            "Answered today",
            `${count(answers)} in ${DAYS} days`,
            ended ? `indexed ${agoWords(ended)}` : "",
          ]
            .filter(Boolean)
            .join(", "),
          bars: series.map((d) => ({
            ...dayBar(d.day, d.answers, "answer", "answers"),
            detail: `${count(d.accounts)} accounts, ${count(d.searches)} searches`,
          })),
        };
        const indexer = !last
          ? "Has never run"
          : running(last)
            ? null
            : stopped(last)
              ? "The last run failed"
              : ended && quiet(ended)
                ? `Has not run since ${agoWords(ended)}`
                : null;
        if (indexer)
          needs.push({
            id: "indexer",
            group: "operations",
            tab: "ai",
            rank: 3,
            where: `${title("ai")}, indexer`,
            words: indexer,
            href: indexingHref,
          });
        const failed = sources.reduce((sum, s) => sum + (s.documents_failed ?? 0), 0);
        if (failed)
          needs.push({
            id: "unindexed",
            group: "operations",
            tab: "ai",
            rank: 4,
            where: `${title("ai")}, works`,
            words: `${count(failed)} could not be indexed`,
            href: indexingHref,
          });
      }),
    // Notification delivery: what was sent each day, and its own list of what needs someone.
    sees("notifications") &&
      read("notifications", async () => {
        const [{ issues, totals }, daily] = await Promise.all([
          notificationIssues(),
          sentByDay(DAYS),
        ]);
        const total = daily.reduce((sum, d) => sum + d.sent, 0);
        const { failedShare } = deliveryOutcomes(totals);
        insights.notifications = {
          label: `Notifications sent on each of the last ${DAYS} days`,
          value: count(totals.sent),
          note: [
            `Sent, due in the last day`,
            failedShare
              ? `${failedShare} failed of sent, failed and missed`
              : "No completed outcomes",
            `${count(total)} sent in ${DAYS} days`,
          ].join(", "),
          bars: daily.map((d) => ({
            ...dayBar(d.date, d.sent, "sent", "sent"),
            detail: d.tests ? `${count(d.tests)} of them Pings` : undefined,
          })),
        };
        // In the section's own order, the worker first.
        for (const [at, issue] of issues.entries())
          needs.push({
            id: `notifications-${issue.name}`,
            group: "operations",
            tab: "notifications",
            rank: 2 + at / 100,
            where: `${title("notifications")}, ${issue.name.toLowerCase()}`,
            words: issue.text,
            href: issue.href ?? tabById("notifications").href,
          });
      }),
  ]);
  // The reads land in any order; the list is always read in one.
  needs.sort((a, b) => a.rank - b.rank || a.id.localeCompare(b.id));
  return { needs, insights };
}
