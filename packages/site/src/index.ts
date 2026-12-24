/**
 * The one definition of what WikiSubmission is made of and where it lives. The navbar, the
 * footer, the landing page and the sitemap read this; nothing redefines a link or a group. Copy
 * here is the copy everywhere.
 */

/** A planned link is kept here and shown nowhere until it is live, so it is never a dead link. */
type LinkStatus = "live" | "planned";

export interface SiteLink {
  label: string;
  href: string;
  /** One sentence saying what the thing is. Shown on the landing page and in menus. */
  description?: string;
  external?: boolean;
  /** The name the work goes by, where the label is its common name: "The Final Testament". */
  formal?: string;
  /**
   * A smaller page of its group: the navbar's panel lists it as a line beneath the tiles, and the
   * group's own page gives it a section in place of a card. The footer lists it as any link.
   */
  row?: boolean;
  /**
   * Said on every link, so a link added before its route is built cannot ship live by omission.
   * A planned link is shown nowhere until it is live.
   */
  status: LinkStatus;
}

export interface SiteGroup {
  id: string;
  label: string;
  description: string;
  links: SiteLink[];
  /**
   * Places that stand elsewhere, which the navbar's panel lists beneath the group's links, one
   * line each, as the Communities panel lists its areas, ahead of the group's own `row` links.
   * The footer and the sitemap leave them out.
   */
  rows?: SiteLink[];
  /**
   * The navbar's one link for the group, in place of its menu: a tap goes straight there. The
   * footer and the landing page still list every link.
   */
  bar?: SiteLink;
  /**
   * The group's own page, a directory of its links as cards. The navbar's group goes there on a
   * press; the footer and the menus title the group with it.
   */
  home?: string;
  /** Listed in the footer alone: the navbar leaves the group out. */
  footerOnly?: boolean;
  /**
   * The group whose pages these are, by its id: a footer-only group's links sit under another
   * group's page, so that group's bar entry is marked on them and its directory lists them.
   */
  partOf?: string;
}

const source = "https://github.com/WikiSubmission";

export const site = {
  name: "WikiSubmission",
  mission:
    "A nonprofit that makes the message of God freely accessible and examinable through open-source apps, tools, and creative works. It exists to empower the seeker, not to rule on the truth.",
  /** The one sentence under the wordmark wherever the organization introduces itself. */
  description:
    "A faith-based nonprofit building open-source technology, resources, and creative works that make the message of God freely accessible and examinable.",
  /** The home page's title and the default card's line. Under 60 characters. */
  tagline: "Scripture, prayer, and reflection",
  /**
   * The default meta description, for a page with nothing more specific to say. One sentence,
   * 120 to 155 characters. The mission is for llms.txt and the brand page, never a description.
   */
  summary:
    "Free, open-source apps, tools, and creative works for worship, study, and community, built by a 501(c)(3) nonprofit in the cause of God.",
  /** The mark on a light ground at a stable path, for structured data and scrapers. The web app serves it. */
  logo: "/logo.png",
  /**
   * The mark on its own dark ground, the home screen icon, for where the ground is not known: an
   * email, which a dark mail client recolors around a picture it leaves as it is. The web app serves it.
   */
  icon: "/apple-touch-icon.png",
  /** Account names where a platform shows one beside a shared link. */
  handles: { x: "@wikisubmission" },
  legal: {
    status: "501(c)(3) nonprofit",
    ein: "39-4876245",
  },
  source,
  /** This repository, for a link to a file's source or its history. */
  repository: `${source}/wikisubmission`,
  /**
   * Whether the repository is public. While it is private, nothing links into it: a page shows
   * a document's date without its history, and llms.txt names no source.
   */
  repositoryPublic: true,
  /**
   * The production bucket the site's stored graphics are in, by path. A page links a kept picture
   * here from every environment, a local one included.
   */
  artwork: "https://api.wikisubmission.org/storage/v1/object/public/artwork",
  /** The one address for anything private, named wherever a page offers one. */
  contact: "contact@wikisubmission.org",
  /**
   * The public origin, for canonical links, the sitemap and where the other hosts redirect: the
   * bare domain, `www.` and `web.` sending their visitors here. Moving the site is this one value.
   */
  url: "https://wikisubmission.org",
  /** Where an account begins and where a signed-in person lands. Not in any group: the navbar's account glyph leads here. */
  signIn: "/signin",
  /**
   * The ways in, wherever a page or a menu names them: Apple and Google alone. A passkey is added
   * once signed in, so it is never what a newcomer is asked to begin with; the sign-in page still
   * offers it to a returning reader where the browser can use one.
   */
  signInWays: "Apple or Google",
  dashboard: "/dashboard",
  /** What a reader keeps to come back to: verses, suras, appendices and Library works. In the account menu and on the Quran's front, beside the book it mostly holds. */
  bookmarks: "/quran/bookmarks",
  /** What a reader has read and searched, to find the way back. In the account menu and at the end of the Scripture bar, beside Bookmarks. */
  history: "/quran/history",
  library: "/library",
  /**
   * SubmissionAI's chat as a page of its own: the conversation the chat's sheet holds, which the
   * sheet's Expand and the navbar's sparkle open. Not in any group: the sparkle is its way in.
   */
  chat: "/chat",
  /** Tracks from the community: the catalog, a genre, an artist and a track beneath it. */
  music: "/music",
  /** The team's alone until its files may be shared, so no group lists it. */
  studio: "/studio",
  /** The prayer times and the month of fasting, for one city; it opens on the prayer times. */
  practices: "/practices",
  /**
   * The Daily reading: the Quran's day for everyone, its passage to learn and its cards. Not in any
   * group: it is a part of the Quran, reached from the Quran's front.
   */
  daily: "/quran/daily",
  /** The legal pages, cited by the sign-in page and listed in the footer. */
  terms: "/legal/terms",
  privacy: "/legal/privacy",
  rights: "/legal/rights",
  /** The Nonprofit group's own documents, at the site's root as its other pages are. */
  listings: "/listing-standard",
  transparency: "/transparency",
  bylaws: "/bylaws",
  discord: "https://discord.gg/ArTXN6cwtk",
  /** The giving page, with the organization's fundraisers and records. */
  donate: "/donate",
  appAvailability: "Available on iPhone, iPad and Android.",
  appStore: "https://apps.apple.com/app/id6444260632",
  /** The Android app's listing. */
  playStore: "https://play.google.com/store/apps/details?id=org.wikisubmission.app",
  /** What we make to install: the app, and the bot a server adds. */
  apps: "/apps",
  /** Adds the bot to a Discord server the person manages, with the permissions it asks for. */
  discordBot:
    "https://discord.com/oauth2/authorize?client_id=978658099474890793&permissions=274877925376&integration_type=0&scope=bot",
  /** Every way to reach us, the address first. */
  contactPage: "/contact",
  /** Whether the site, the app's API and SubmissionAI are up: UptimeRobot's page on our domain. */
  status: "https://status.wikisubmission.org",
  /**
   * The status page's badge, which UptimeRobot draws and keeps current itself, for the footer: the
   * picture its embed frames, as wide as what it says; `theme` takes `light` or `dark`.
   */
  statusBadge: "https://badge.uptimerobot.com/psp/8deae7b2708f81714527e29db99cee03.svg?style=text",
  /** Who watches them, credited at the footer's foot, as the plan they give the nonprofit asks. */
  monitor: { name: "UptimeRobot", href: "https://uptimerobot.com" },
} as const;

type SocialId = "github" | "discord" | "youtube" | "x";

interface SocialLink {
  id: SocialId;
  label: string;
  href: string;
}

/** Where to find us, in the order the glyph row shows them. The glyph for each id lives in `@ws/ui`. */
export const socials: SocialLink[] = [
  { id: "github", label: "GitHub", href: site.source },
  { id: "discord", label: "Discord", href: site.discord },
  { id: "youtube", label: "YouTube", href: "https://youtube.com/@wikisubmission" },
  { id: "x", label: "X", href: "https://x.com/wikisubmission" },
];

/** The giving page, asked for in the calls and listed under the nonprofit alike. */
const donate: SiteLink = {
  label: "Donate",
  href: site.donate,
  description: "Fund the work directly.",
  status: "live",
};

/**
 * What the organization asks of a reader, under its description in the footer: support the work.
 * The Discord is found among the social marks, not asked for beside it.
 */
export const calls: SiteLink[] = [donate];

/** What Studio is, in the menu, the footer and under its own name. */
export const STUDIO_LINE = "Curated creative works for your own projects.";

/** Every group as it is written, each described as it will be with all of its links live. */
const groups: SiteGroup[] = [
  {
    id: "scripture",
    label: "Scripture",
    description: "The Old, New, and Final Testament.",
    home: "/scripture",
    links: [
      {
        label: "Quran",
        href: "/quran",
        description: "The Final Testament.",
        formal: "The Final Testament",
        status: "live",
      },
      {
        label: "Bible",
        href: "/bible",
        description: "The Old & New Testament.",
        formal: "Old & New Testament",
        status: "planned",
      },
      {
        label: "Apps",
        href: site.apps,
        description: "iPhone, iPad, Android, and Discord.",
        row: true,
        status: "live",
      },
    ],
    rows: [
      { label: "Topics", href: "/topics", status: "live" },
      { label: "SubmissionAI", href: site.chat, status: "live" },
    ],
  },
  {
    id: "practices",
    label: "Practices",
    description: "Prayer and fasting, for your city.",
    bar: { label: "Practices", href: site.practices, status: "live" },
    links: [
      {
        label: "Prayer times",
        href: `${site.practices}/prayer-times`,
        description: "Today's five prayers and the next one, for your city.",
        status: "live",
      },
      {
        label: "Fasting",
        href: `${site.practices}/fasting`,
        description: "The month of fasting day by day, from dawn to sunset.",
        status: "live",
      },
    ],
  },
  {
    id: "library",
    label: "Library",
    description: "Books, recordings, newsletters and articles.",
    bar: { label: "Library", href: site.library, status: "live" },
    links: [
      {
        label: "Library",
        href: site.library,
        description: "The shared catalog, with reading, transcripts and original sources.",
        status: "live",
      },
    ],
  },
  {
    id: "community",
    label: "Communities",
    description: "Open to everyone.",
    bar: { label: "Communities", href: "/communities", status: "live" },
    links: [
      {
        label: "Physical",
        href: "/communities",
        description: "Submitters who gather near you, city by city.",
        status: "live",
      },
      {
        label: "Online",
        href: "/communities/online",
        description: "The groups that meet online.",
        status: "live",
      },
      { label: "Blog", href: "/blog", description: "Notes from the team.", status: "planned" },
      {
        label: "Newsletters",
        href: "/newsletters",
        description: "Every issue, searchable.",
        status: "planned",
      },
    ],
  },
  {
    // Media's own page waits for the archive: until then its address leads to Music, and the group is
    // Music alone.
    id: "music",
    label: "Music",
    description: "Tracks from the community, by artist and by genre.",
    bar: { label: "Music", href: site.music, status: "live" },
    links: [
      {
        label: "Archive",
        href: "/media/archive",
        description: "Audio and video, transcribed and searchable to the second.",
        status: "planned",
      },
      {
        label: "Music",
        href: site.music,
        description: "Tracks from the community, by artist and by genre.",
        status: "live",
      },
    ],
  },
  {
    id: "studio",
    label: "Studio",
    description: STUDIO_LINE,
    bar: { label: "Studio", href: site.studio, status: "live" },
    links: [{ label: "Studio", href: site.studio, description: STUDIO_LINE, status: "live" }],
  },
  {
    id: "developers",
    label: "Developers",
    description: "How the services are running.",
    footerOnly: true,
    links: [
      {
        label: "Status",
        href: site.status,
        description: "Whether the site, the app, and SubmissionAI are up.",
        external: true,
        status: "live",
      },
    ],
  },
  {
    // The id is a stored key (the section bar); the label is the group's name. Its own pages
    // stand at the site's root; the policies the footer lists as Legal live under /legal.
    id: "legal",
    label: "Nonprofit",
    description: "Our records, bylaws, and policies, and how to reach us.",
    home: "/nonprofit",
    links: [
      {
        label: "Transparency",
        href: site.transparency,
        description: "What comes in, where it goes, and the records behind it.",
        status: "live",
      },
      {
        label: "Bylaws",
        href: site.bylaws,
        description: "How the board directs the organization.",
        status: "live",
      },
      {
        label: "Listing standard",
        href: site.listings,
        description: "What every community listing is held to, and how one is decided.",
        status: "live",
      },
      donate,
      {
        label: "Contact",
        href: site.contactPage,
        description: "Our email, and where else to find us.",
        status: "live",
      },
    ],
  },
  {
    id: "policies",
    label: "Legal",
    description: "The terms for using what we make, and what we collect.",
    footerOnly: true,
    // They live under /legal and share Nonprofit's section bar.
    partOf: "legal",
    links: [
      {
        label: "Privacy policy",
        href: site.privacy,
        description: "What we collect, which is as little as possible.",
        status: "live",
      },
      {
        label: "Terms of service",
        href: site.terms,
        description: "The terms for using what we make.",
        status: "live",
      },
      {
        label: "Rights and credits",
        href: site.rights,
        description: "Who holds what we publish, who translated it, and how it may be shared.",
        status: "live",
      },
    ],
  },
];

export const isLive = (link: SiteLink) => link.status === "live";

/**
 * A group in the words that are true today. Its own description names everything it will hold,
 * so while only one of several links is live the group is described by that link, and takes its
 * own description back as the others arrive, with nothing to reword here. A `row` link is a
 * smaller page, which the description never names, so it counts on neither side.
 */
const described = (g: SiteGroup): string => {
  const main = g.links.filter((l) => !l.row);
  const live = main.filter(isLive);
  const only = live.length === 1 && main.length > 1 ? live[0] : undefined;
  return only?.description ?? g.description;
};

/** Every group, planned links and all, described for what is live. */
export const siteGroups: SiteGroup[] = groups.map((g) => ({ ...g, description: described(g) }));

/**
 * The groups as the navbar and the footer show them: each group's live links in its order, and
 * its bar link only while that is live. A group with nothing live yet is left out until it has
 * something; its plans stay here, in the site map.
 */
export const liveGroups: SiteGroup[] = siteGroups
  .map(({ bar, ...g }) => ({
    ...g,
    ...(bar && isLive(bar) ? { bar } : {}),
    links: g.links.filter(isLive),
    ...(g.rows ? { rows: g.rows.filter(isLive) } : {}),
  }))
  .filter((g) => g.links.length > 0 || g.bar !== undefined);

/** The groups the navbar shows: the live ones, less those listed in the footer alone. */
export const navGroups: SiteGroup[] = liveGroups.filter((g) => !g.footerOnly);

/** The first destinations in the phone menu, drawn from the live site map. */
export const quickLinks = [
  { href: "/quran", label: "Read the Quran" },
  { href: site.library, label: "Browse the Library" },
  { href: `${site.practices}/prayer-times`, label: "Prayer times" },
  { href: "/communities", label: "Find a community" },
].flatMap(({ href, label }) => {
  const link = navGroups.flatMap((group) => group.links).find((entry) => entry.href === href);
  return link ? [{ ...link, label }] : [];
});

/** The first row of a group's menu, and of its list in the footer: the group's own page. */
export const OVERVIEW = "Overview";

/**
 * One entry in the navbar: a group as the bar shows it. Every entry is the same two things, so
 * no word in the bar behaves unlike its neighbor: a link to `href` and a button that opens
 * its panel of `links`, with its `rows` beneath. `within` is every address the entry stands for,
 * the live links of a group that is part of it included, so the bar can mark it while the reader
 * is on any of them.
 */
export interface BarItem {
  id: string;
  label: string;
  /** Where a press lands: the group's bar link, else its own page, else its first link. */
  href: string;
  description: string;
  links: SiteLink[];
  /**
   * The lines beneath the panel's links: the group's rows, its own `row` links, then the live
   * links of a group that is part of it (Nonprofit's policies).
   */
  rows: SiteLink[];
  within: string[];
}

/** The live links of the groups that are part of a group, by its id. */
export const partLinks = (id: string): SiteLink[] =>
  liveGroups.filter((g) => g.partOf === id).flatMap((g) => g.links);

/** The navbar's entries, one for each of its groups that has somewhere to land. */
export const barItems: BarItem[] = navGroups.flatMap((g): BarItem[] => {
  const href = g.bar?.href ?? g.home ?? g.links[0]?.href;
  if (!href) return [];
  return [
    {
      id: g.id,
      label: g.bar?.label ?? g.label,
      href,
      description: g.description,
      links: g.links.filter((l) => !l.row),
      rows: [...(g.rows ?? []), ...g.links.filter((l) => l.row), ...partLinks(g.id)],
      within: [...new Set([href, ...[...g.links, ...partLinks(g.id)].map((l) => l.href)])],
    },
  ];
});
