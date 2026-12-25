import { atLeast, type Role } from "@ws/db";
import { site } from "@ws/site";
import { longestMatch } from "./navigation.ts";

/** The glyph a section shows in the sidebar, by name; the sidebar maps each to its component. */
export type TabGlyph =
  | "person"
  | "people"
  | "usage"
  | "globe"
  | "sparkle"
  | "book"
  | "bell"
  | "mail"
  | "alert"
  | "gift"
  | "gear"
  | "language"
  | "music"
  | "photo"
  | "table"
  | "info"
  | "edit";

/** A section's address: under the dashboard, the least role that sees it, then its id. */
const section = (role: Role, id: string) => `${site.dashboard}/${role}/${id}`;

/**
 * The dashboard's sections, by the work they hold, each with the least role that sees it. That
 * role leads the section's address, `/dashboard/<role>/<section>`; Members alone stands apart
 * from rank, at `/dashboard/organization`, its pages beneath it. A section contains one or more
 * pages from TOOLS. Profile is everyone's door; personal settings and notifications are sections
 * of their own.
 */
export const TABS = [
  {
    id: "profile",
    title: "Profile",
    href: section("member", "profile"),
    minimum: "member",
    glyph: "person",
  },
  {
    id: "member-notifications",
    title: "Notifications",
    href: section("member", "notifications"),
    minimum: "member",
    glyph: "bell",
  },
  {
    id: "member-settings",
    title: "Settings",
    href: section("member", "settings"),
    minimum: "member",
    glyph: "gear",
  },
  {
    id: "communities",
    title: "Communities",
    href: section("contributor", "communities"),
    minimum: "contributor",
    grant: "communities",
    glyph: "globe",
  },
  {
    id: "app-activity",
    title: "App activity",
    href: section("developer", "app-activity"),
    minimum: "developer",
    glyph: "usage",
  },
  {
    id: "members",
    title: "Members",
    href: `${site.dashboard}/organization`,
    minimum: "contributor",
    glyph: "people",
  },
  {
    id: "requests",
    title: "Requests",
    href: `${site.dashboard}/organization/requests`,
    minimum: "developer",
    glyph: "info",
  },
  {
    id: "library",
    title: "Library",
    href: section("contributor", "library"),
    minimum: "contributor",
    glyph: "book",
  },
  {
    id: "quran",
    title: "Quran",
    href: section("contributor", "quran"),
    minimum: "contributor",
    glyph: "language",
  },
  {
    id: "music",
    title: "Music",
    href: section("contributor", "music"),
    minimum: "contributor",
    glyph: "music",
  },
  {
    id: "studio",
    title: "Studio",
    href: section("contributor", "studio"),
    minimum: "contributor",
    glyph: "photo",
  },
  {
    id: "writers",
    title: "Writers",
    href: section("admin", "writers"),
    minimum: "admin",
    glyph: "edit",
  },
  {
    id: "notifications",
    // Named for what it sends, since a member's own Notifications stands in the same dashboard.
    title: "Push & Mails",
    href: section("developer", "notifications"),
    minimum: "developer",
    glyph: "mail",
  },
  {
    id: "notices",
    // What the site and the apps tell readers; a reader's own list of them is their Notices.
    title: "Alerts",
    href: section("developer", "notices"),
    minimum: "developer",
    glyph: "alert",
  },
  {
    id: "whats-new",
    // What a version of the apps brought, shown once after updating; an alert is for a span of time.
    title: "What's New",
    href: section("developer", "whats-new"),
    minimum: "developer",
    glyph: "gift",
  },
  {
    id: "ai",
    title: "AI",
    href: section("developer", "ai"),
    minimum: "developer",
    glyph: "sparkle",
  },
  {
    id: "data",
    title: "Data",
    href: section("developer", "data"),
    minimum: "developer",
    glyph: "table",
  },
] as const satisfies ReadonlyArray<{
  id: string;
  title: string;
  href: string;
  minimum: Role;
  /** A concern whose edit grant opens it below its least role (`opens`). */
  grant?: string;
  glyph: TabGlyph;
}>;

export type Tab = (typeof TABS)[number];
export type TabId = Tab["id"];

export type DashboardGroupId = "people" | "content" | "operations" | "account";

/**
 * The dashboard is arranged by the work people came to do. Roles still decide which entries a
 * person can open; they no longer have to understand that permission ladder to find a section.
 */
export const DASHBOARD_GROUPS = [
  {
    id: "people",
    title: "People",
    tabs: ["members", "app-activity", "communities", "requests"],
  },
  {
    id: "content",
    title: "Content",
    tabs: ["library", "quran", "music", "studio", "writers"],
  },
  {
    id: "operations",
    title: "Operations",
    tabs: ["ai", "notifications", "notices", "whats-new", "data"],
  },
  {
    id: "account",
    title: "Your account",
    tabs: ["profile", "member-notifications", "member-settings"],
  },
] as const satisfies ReadonlyArray<{
  id: DashboardGroupId;
  title: string;
  tabs: readonly TabId[];
}>;

/**
 * The dashboard's front, for a role with work: what needs someone, then every section it opens
 * under its work group with a line of where it stands. It stands outside TABS, since it holds no
 * tool of its own.
 */
export const OVERVIEW = {
  title: "Overview",
  href: site.dashboard,
  description: "Review recent activity, check what needs attention and open a section to see more.",
} as const;

/**
 * Whether a path is the dashboard's front, whole or narrowed to one group, with or without a
 * trailing slash. No section is the place there.
 */
export const isOverview = (path: string): boolean =>
  path.replace(/\/$/, "") === OVERVIEW.href || overviewGroupAt(path) !== undefined;

export interface DashboardGroup {
  id: DashboardGroupId;
  title: string;
  /** The group's own overview, a view of the dashboard's front. */
  href: string;
  tabs: Tab[];
}

/** A work group's overview: the dashboard's front, narrowed to that group. */
export const groupHref = (id: DashboardGroupId) => `${site.dashboard}/${id}`;

/** The group a path is the overview of, or none. */
export const overviewGroupAt = (path: string): DashboardGroupId | undefined =>
  DASHBOARD_GROUPS.find((group) => path.replace(/\/$/, "") === groupHref(group.id))?.id;

/** Whether a string names a work group, as an overview's address does. */
export const isDashboardGroup = (value: string): value is DashboardGroupId =>
  DASHBOARD_GROUPS.some((group) => group.id === value);

export interface Tool {
  id: string;
  href: string;
  title: string;
  /** The page's meta description, 50 to 160 characters. */
  description: string;
  tab: TabId;
  /** The least role that opens it. The navigation, the page and the gate read this one value. */
  minimum: Role;
  /** A concern whose edit grant opens it below its least role (`opens`). */
  grant?: string;
  /**
   * The least role whose changes it saves, when that is above `minimum`; below it the tool's
   * controls show closed.
   */
  changes?: Role;
  /**
   * The section's own tool: it lives at the section's address and the trail does not name it,
   * since the section's name says it; it is still the section's first page.
   */
  root?: true;
  /**
   * How a record opens: as a page of its own, which says its name and how it stands and takes the
   * place of the section's head (`_frame/flow`), or, left out, as a sheet over the tool.
   */
  records?: "page";
  /**
   * The keys of its own address that open a page within it, outermost first (a category, then a
   * collection), which takes the place of the section's head as a record's page does.
   */
  within?: readonly string[];
}

/** Where a page stands in its tool: how far down, and which page it is among those as far down. */
export interface Level {
  depth: number;
  key: string;
}

/** How far down a tool its address is: 0 on its own page, then `within`, then its records' pages. */
export function levelAt(tool: Tool, path: string, given: (key: string) => string | null): Level {
  if (tool.records !== "page") return { depth: 0, key: "" };
  const within = tool.within ?? [];
  if (path !== tool.href) {
    const below = path.slice(tool.href.length).split("/").filter(Boolean);
    return { depth: within.length + below.length, key: below.join("/") };
  }
  for (const [i, name] of [...within.entries()].reverse()) {
    const value = given(name);
    if (value) return { depth: i + 1, key: `${name}=${value}` };
  }
  return { depth: 0, key: "" };
}

export const tabById = (id: TabId): Tab => TABS.find((t) => t.id === id) as Tab;

const at = (tab: TabId, tool: string) => `${tabById(tab).href}/${tool}`;

/**
 * Every page on the dashboard, in the order it appears beneath its section. A new page is an
 * entry here and a route folder at its address, `/dashboard/<role>/<tab>/<tool>` (the section's
 * folder for its `root` tool), whose page or layout calls `requireTool` with its id; its place in
 * navigation and its gate follow from the entry, and `lib/dashboard/registry.test.ts` fails when
 * the route or the gate is missing. A page's records (a source and its documents, a run) open in
 * one sheet over it, never a second sheet. A page a role cannot open is not in its list.
 */
export const TOOLS = [
  {
    id: "app-activity",
    href: tabById("app-activity").href,
    root: true,
    title: "App activity",
    description:
      "Daily use of the iOS and Android apps, including signed-out installs and returning readers, with reading and search totals from account history.",
    tab: "app-activity",
    minimum: "developer",
  },
  {
    id: "library-works",
    href: tabById("library").href,
    root: true,
    title: "Works",
    description:
      "Every work in the Library by section and series: its credits, files, text, and whether readers and SubmissionAI see it.",
    tab: "library",
    minimum: "contributor",
  },
  {
    id: "library-shelves",
    href: at("library", "shelves"),
    title: "Shelves",
    description:
      "How the Library is arranged: its sections, the series within them and how each sorts, and the topics works are filed under.",
    tab: "library",
    minimum: "contributor",
  },
  {
    id: "library-positions",
    href: at("library", "positions"),
    title: "Positions",
    description:
      "What the Library's works teach, as statements with their supporting quotes: proposed, reviewed by an admin, and read by SubmissionAI.",
    tab: "library",
    minimum: "contributor",
  },
  {
    id: "quran-translations",
    href: tabById("quran").href,
    root: true,
    records: "page",
    title: "Translations",
    description:
      "The Quran in each language, verse by verse: how far each has come, and where to pick up writing its words, subtitles and footnotes.",
    tab: "quran",
    minimum: "contributor",
  },
  {
    id: "quran-recitations",
    href: at("quran", "recitations"),
    records: "page",
    title: "Recitations",
    description:
      "The Quran recited, a file a verse: add a reciter and their files, choose when readers hear them, and offer them in Studio.",
    tab: "quran",
    minimum: "contributor",
  },
  {
    id: "music",
    href: tabById("music").href,
    root: true,
    records: "page",
    title: "Tracks",
    description:
      "The music on WikiSubmission: make a track from a line, add a recording, hear what is being made, and choose what listeners hear.",
    tab: "music",
    minimum: "contributor",
  },
  {
    id: "music-artists",
    href: at("music", "artists"),
    records: "page",
    title: "Artists",
    description:
      "Who the music on WikiSubmission is credited to, in the order listeners browse them: add an artist, or open one to change it.",
    tab: "music",
    minimum: "contributor",
  },
  {
    id: "music-genres",
    href: at("music", "genres"),
    records: "page",
    title: "Genres",
    description:
      "What the music on WikiSubmission is filed under, in the order listeners browse it: add a genre, or open one to change it.",
    tab: "music",
    minimum: "contributor",
  },
  {
    id: "studio",
    title: "Files",
    href: tabById("studio").href,
    root: true,
    records: "page",
    within: ["shelf", "collection"],
    description:
      "Creative work for the team: add files, say what each is and who made it, and file them by subject.",
    tab: "studio",
    minimum: "contributor",
  },
  {
    id: "writers",
    href: tabById("writers").href,
    root: true,
    title: "Writers",
    description:
      "What SubmissionAI writes ahead on its own: each writer's settings and spending, what it has written and will write next, and its recent jobs.",
    tab: "writers",
    minimum: "admin",
  },
  {
    id: "profile-overview",
    href: tabById("profile").href,
    root: true,
    title: "Profile",
    description:
      "Your WikiSubmission account: who you are signed in as, your role and what you may edit, your practices and your AI allowance.",
    tab: "profile",
    minimum: "member",
  },
  {
    id: "settings",
    href: tabById("member-settings").href,
    root: true,
    title: "Settings",
    description:
      "Your settings: your profile, how you sign in, and the sessions you are signed in with.",
    tab: "member-settings",
    minimum: "member",
  },
  {
    id: "my-notifications",
    href: tabById("member-notifications").href,
    root: true,
    title: "Notifications",
    description:
      "What reaches you and where: prayer times, fasting, the day's words and announcements, by notification or email, and the devices that take them.",
    tab: "member-notifications",
    minimum: "member",
  },
  {
    id: "physical",
    href: at("communities", "physical"),
    title: "Physical",
    description:
      "The submitters' communities around the world: each place, its Friday meetup, and the people to reach.",
    tab: "communities",
    minimum: "contributor",
    grant: "communities",
  },
  {
    id: "online",
    href: at("communities", "online"),
    title: "Online",
    description:
      "The submitters' groups online, Discord servers, WhatsApp and Facebook groups among them, by platform, language and size.",
    tab: "communities",
    minimum: "contributor",
  },
  {
    id: "members",
    href: at("members", "members"),
    title: "Accounts",
    description:
      "Everyone with a WikiSubmission account, by role: who they are, when they joined, and, for an admin, the role each holds.",
    tab: "members",
    minimum: "developer",
    changes: "admin",
  },
  {
    id: "requests",
    href: tabById("requests").href,
    root: true,
    title: "Requests",
    description:
      "What people have asked to edit, open first, to approve or decline; a permission is removed on the member's own page.",
    tab: "requests",
    minimum: "developer",
  },
  {
    id: "team",
    href: at("members", "team"),
    title: "Team",
    description:
      "The people of WikiSubmission, the board and everyone above member, highest first, each opening a card with their title and a few words.",
    tab: "members",
    minimum: "contributor",
  },
  {
    id: "signatures",
    href: at("members", "signatures"),
    title: "Signatures",
    description:
      "The documents the directors sign, the bylaws and the Listing standard among them: who has signed each text as it stands, and your own signature.",
    tab: "members",
    minimum: "board",
  },
  {
    id: "submissionai",
    href: at("ai", "submissionai"),
    title: "SubmissionAI",
    description:
      "SubmissionAI in full: the shelves as it answers from them, the indexer's runs and readers, the prompts, and the allowances and limits.",
    tab: "ai",
    minimum: "developer",
    changes: "admin",
  },
  {
    id: "external",
    href: at("ai", "external"),
    title: "External",
    description:
      "The AI providers in full: each day's Claude and OpenAI usage and cost for the last month, and the organization's API keys.",
    tab: "ai",
    minimum: "developer",
  },
  {
    id: "notification-activity",
    href: at("notifications", "activity"),
    title: "Activity",
    description:
      "Each notification the worker planned or sent in the last month, by status: when it was due, the devices it went to, and why one failed.",
    tab: "notifications",
    minimum: "developer",
  },
  {
    id: "notification-announcements",
    href: at("notifications", "announcements"),
    title: "Announcements",
    description:
      "News for members and visitors, by notification and email: what went, to whom, and how it landed. Admins write and withdraw them.",
    tab: "notifications",
    minimum: "developer",
    changes: "admin",
  },
  {
    id: "notification-content",
    href: at("notifications", "content"),
    title: "Automatic",
    description:
      "What notifications say: each kind's title and body, which admins change, and the day's words written ahead for the Daily reading, which developers replace.",
    tab: "notifications",
    minimum: "developer",
    changes: "admin",
  },
  {
    id: "notification-devices",
    href: at("notifications", "devices"),
    title: "Devices",
    description:
      "Every phone and browser that takes notifications: whose it is, whether it is on, when it was last seen, and what was sent to it.",
    tab: "notifications",
    minimum: "developer",
    changes: "admin",
  },
  {
    id: "notices",
    href: tabById("notices").href,
    root: true,
    title: "Alerts",
    description:
      "What the site and the apps tell readers: the strip atop the site, cards on the account, and the list. Admins write, change and retire them.",
    tab: "notices",
    minimum: "developer",
    changes: "admin",
  },
  {
    id: "whats-new",
    href: tabById("whats-new").href,
    root: true,
    title: "What's New",
    description:
      "What each version of the apps brought: an edition of a few features, shown once after updating and kept in Settings. Admins write and publish them.",
    tab: "whats-new",
    minimum: "developer",
    changes: "admin",
  },
  {
    id: "data-quran",
    href: tabById("data").href,
    root: true,
    records: "page",
    title: "Quran",
    description:
      "Every verse of the Quran as stored: its text, subtitle, footnote, words and sura titles in every language, each corrected in place.",
    tab: "data",
    minimum: "developer",
  },
] as const satisfies readonly Tool[];

export type ToolId = (typeof TOOLS)[number]["id"];

/** Who opens what: a role, and the concerns its holder keeps by a permission beyond it. */
export interface Access {
  role: Role | null | undefined;
  concerns?: readonly string[];
  requestCount?: number;
}

/**
 * Whether someone opens a section or a page: their role reaches its least, or they hold a
 * permission of the concern it names.
 */
export const opens = (access: Access, entry: { minimum: Role; grant?: string }): boolean => {
  if (!atLeast(access.role, "member")) return false;
  return (
    atLeast(access.role, entry.minimum) ||
    (entry.grant !== undefined && (access.concerns ?? []).includes(entry.grant))
  );
};

/** The sections someone opens, in the registry's order. */
const tabsFor = (access: Access): Tab[] => TABS.filter((t) => opens(access, t));

/** The work-based groups shown in the sidebar, with places the viewer cannot open left out. */
export const dashboardGroupsFor = (access: Access): DashboardGroup[] => {
  const allowed = new Set(tabsFor(access).map((tab) => tab.id));
  return DASHBOARD_GROUPS.map((group) => ({
    id: group.id,
    title: group.title,
    href: groupHref(group.id),
    tabs: group.tabs.filter((id) => allowed.has(id)).map(tabById),
  })).filter((group) => group.tabs.length);
};

/** Where a person's permissions stand: a section of their Profile. */
export const permissionsHref = `${site.dashboard}/member/profile#permissions`;

/** The viewer's own account pages, as the navbar's account menu lists them. */
export const accountTabsFor = (access: Access): Tab[] =>
  dashboardGroupsFor(access).find((group) => group.id === "account")?.tabs ?? [];

/** The sidebar group that holds a section. */
export const dashboardGroupForTab = (tab: Tab): Omit<DashboardGroup, "tabs"> => {
  const group = DASHBOARD_GROUPS.find((candidate) =>
    (candidate.tabs as readonly TabId[]).includes(tab.id),
  );
  if (!group) throw new Error(`Dashboard tab ${tab.id} has no navigation group`);
  return { id: group.id, title: group.title, href: groupHref(group.id) };
};

/** The tools someone opens in one tab, in the registry's order. */
export const toolsFor = (access: Access, tab: TabId): Tool[] =>
  TOOLS.filter((t) => t.tab === tab && opens(access, t));

export const toolById = (id: ToolId): Tool => TOOLS.find((t) => t.id === id) as Tool;

/** Whether a section has pages of its own to tell apart, so a panel names the page it is on. */
export const tabHasPages = (tab: TabId): boolean => TOOLS.filter((t) => t.tab === tab).length > 1;

/** The tab a path is in: the longest tab address it begins with. */
export const tabAt = (path: string): Tab => longestMatch(TABS, path) ?? TABS[0];

/** The tool a path is in, its own page or a record's page over it. */
export const toolAt = (path: string): Tool | undefined => longestMatch(TOOLS, path);

/** The panel's address for scrolling and fades. A record or list view keeps its owning tool. */
export const panelHref = (path: string): string =>
  isOverview(path) ? path.replace(/\/$/, "") : (toolAt(path)?.href ?? tabAt(path).href);

/** Whether someone opens any section beyond their own account, so the front has work to list. */
export const hasWork = (access: Access): boolean =>
  dashboardGroupsFor(access).some((group) => group.id !== "account");

/** Where someone lands: the Overview where they have work, else Profile. */
export const homeFor = (access: Access): string =>
  hasWork(access) ? OVERVIEW.href : tabById("profile").href;

/** Search only the pages the viewer can open, including pages inside a section. */
export function findDashboardPages(access: Access, query: string) {
  const words = query.trim().toLowerCase().split(/\s+/);
  if (!words[0]) return [];
  const matches = (name: string) => words.every((word) => name.toLowerCase().includes(word));
  const groups = dashboardGroupsFor(access);
  const results: { tab: Tab | null; page: Pick<Tool, "id" | "href" | "title"> }[] = [];
  if (groups.some((group) => group.id !== "account")) {
    if (matches(OVERVIEW.title)) results.push({ tab: null, page: { ...OVERVIEW, id: "overview" } });
    for (const group of groups) {
      if (matches(`${group.title} ${OVERVIEW.title}`)) {
        results.push({
          tab: null,
          page: { id: `overview-${group.id}`, href: group.href, title: group.title },
        });
      }
    }
  }
  for (const group of groups) {
    for (const tab of group.tabs) {
      for (const page of toolsFor(access, tab.id)) {
        if (matches(`${group.title} ${tab.title} ${page.title}`)) results.push({ tab, page });
      }
    }
  }
  // Enter opens the first match. Prefer a page's own name to a match in its section.
  const rank = ({ page }: (typeof results)[number]) => {
    const title = page.title.toLowerCase();
    return title === words.join(" ") ? 0 : matches(title) ? 1 : 2;
  };
  return results.sort((a, b) => rank(a) - rank(b));
}
