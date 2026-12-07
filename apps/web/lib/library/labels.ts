import type { LibraryEntry, LibraryTile, Row } from "@ws/db";
import { describe } from "@ws/site/meta";
import { longDay } from "../format.ts";

/**
 * How a shelf draws a work, read from what the work is rather than named for a shelf, as the
 * app's `WorkLook` reads it (`docs/Features/submission-library.md`, Cards): scripture as a
 * poster, its title and its author on the tone; a recording with a picture as its picture over
 * its words; an issue of a newsletter as its masthead, its issue and the articles it lists; and
 * everything else, a book, a post, a paper, a document, a talk with no picture, as a card of its
 * words in the issue's manner (the tone stood out too much for a shelf of reading).
 * Nothing stands for the kind: no glyph, no label the words do not say.
 */
export type WorkLook = "poster" | "video" | "issue" | "story";
const LOOK_ORDER: readonly WorkLook[] = ["poster", "video", "issue", "story"];

export function workLook(work: Pick<LibraryTile, "format" | "cover">): WorkLook {
  if (work.format === "scripture") return "poster";
  if (work.format === "recording" && work.cover) return "video";
  if (work.format === "newsletter") return "issue";
  return "story";
}

/**
 * How many of a shelf's works a width holds, by their look: large, so a card holds its title
 * and what the work is about, three or four to a desk and a card and a half to a phone.
 */
export const SHELF_SIZE: Record<WorkLook, "regular" | "large" | "extraLarge"> = {
  poster: "large",
  video: "large",
  issue: "large",
  story: "large",
};

/**
 * The credit short enough for a card's foot: an organization's name of three words or more as
 * its initials ("ICS" for International Community of Submitters, the small words left out), a
 * person's name whole.
 */
export function creditInitials(credit: string): string {
  const words = credit.split(" ").filter(Boolean);
  if (words.length < 3) return credit;
  const initials = words.filter((w) => /^[A-Z]/.test(w)).map((w) => w[0]);
  return initials.length >= 2 ? initials.join("") : credit;
}

/**
 * The look a shelf draws every one of its works in: the one most of them take, so a row or a
 * grid stands as one thing and a stray work of another kind takes the row's shape.
 */
export function shelfLook(works: ReadonlyArray<Pick<LibraryTile, "format" | "cover">>): WorkLook {
  const counts = new Map<WorkLook, number>();
  for (const w of works) {
    const look = workLook(w);
    counts.set(look, (counts.get(look) ?? 0) + 1);
  }
  let best: WorkLook = "story";
  let most = 0;
  for (const look of LOOK_ORDER) {
    const n = counts.get(look) ?? 0;
    if (n > most) {
      best = look;
      most = n;
    }
  }
  return best;
}

/**
 * An issue's title as its masthead over its issue, as the newsletters are named ("Submitters
 * Perspective, March 1990"): the name before the first comma, the issue after it. A title with
 * no comma is the issue alone.
 */
export function issueParts(title: string): { masthead: string; issue: string } {
  const at = title.indexOf(", ");
  return at > 0
    ? { masthead: title.slice(0, at), issue: title.slice(at + 2) }
    : { masthead: "", issue: title };
}

export const LIBRARY_KINDS = [
  { value: "book", label: "Book", title: "Books", tone: "indigo" },
  { value: "recording", label: "Recording", title: "Recordings", tone: "teal" },
  { value: "newsletter", label: "Newsletter", title: "Newsletters", tone: "sage" },
  { value: "article", label: "Article", title: "Articles", tone: "amber" },
  { value: "document", label: "Document", title: "Documents", tone: "plum" },
  { value: "scripture", label: "Scripture", title: "Scripture", tone: "rose" },
] as const;

/**
 * The tone of a section's cards: every work in a category shares one, whatever its kind, so a
 * shelf reads as one place. A section the site has not named takes one from its slug.
 */
const SECTION_TONES = {
  scripture: "rose",
  books: "indigo",
  archives: "teal",
  community: "amber",
} as const;
const TONE_ORDER = ["indigo", "teal", "sage", "amber", "rose", "plum"] as const;

export function librarySectionTone(slug: string | null | undefined) {
  const named = SECTION_TONES[slug as keyof typeof SECTION_TONES];
  if (named) return named;
  let h = 0;
  for (const ch of slug ?? "") h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TONE_ORDER[h % TONE_ORDER.length] ?? "indigo";
}

/** How a work's text stands as a source. */
export const LIBRARY_AUTHORITY_LABELS = {
  unresolved: "Not yet confirmed",
  scripture: "Scripture",
  primary: "The author's own work",
  secondary: "Commentary or other writing",
} as const;

export const libraryFormat = (format: string | null) =>
  LIBRARY_KINDS.find((kind) => kind.value === format)?.label ?? "Work";

/**
 * A work's description for search results and link previews: its own where it says enough, else
 * what it is, who made it, when, and where in the Library it sits, from its record, so no two works
 * share one sentence (one for every work had read as the same page 2,400 times). 50 to 160
 * characters, as `pageMeta` holds every description.
 */
export function workDescription(
  w: Pick<
    LibraryEntry,
    "title" | "description" | "author" | "publisher" | "format" | "published_on" | "section_title"
  >,
): string {
  const own = w.description ? describe(w.description, 160) : "";
  if (own.length >= 50) return own;
  const label = libraryFormat(w.format).toLowerCase();
  // Scripture is no countable thing; the rest take an article.
  const kind = w.format === "scripture" ? label : `${/^[aeiou]/.test(label) ? "an" : "a"} ${label}`;
  const by = w.author ? ` by ${w.author}` : w.publisher ? ` from ${w.publisher}` : "";
  // The year set off on both sides, so the place after it reads on: "1981, in the Library's".
  const year = w.published_on ? `, ${w.published_on.slice(0, 4)},` : "";
  const where = w.section_title ? ` in the Library's ${w.section_title}` : " in the Library";
  const named = `${w.title ?? ""}: ${kind}${by}${year}${where}.`;
  if (w.title && named.length >= 50 && named.length <= 160) return named;
  // A title too long to lead, or too short to say enough: what it is, and what the page holds.
  const plain = `${kind[0]?.toUpperCase()}${kind.slice(1)}${by}${year}${where}, with its credits and where else it lives.`;
  return describe(plain, 160);
}
export function libraryLocation(
  part: Pick<Row<"library_text_parts">, "location_kind" | "start_seconds" | "page" | "position">,
) {
  if (part.location_kind === "time") {
    const seconds = Math.floor(part.start_seconds ?? 0);
    const minutes = Math.floor(seconds / 60);
    return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
  }
  return part.page ? `Page ${part.page}` : `Part ${part.position + 1}`;
}

export function libraryReader(ref: Row<"library_works">["domain_ref"]) {
  if (!ref || typeof ref !== "object" || Array.isArray(ref)) return null;
  if (ref.kind === "chapter" && typeof ref.chapter === "number") return `/quran/${ref.chapter}`;
  if (ref.kind === "document" && typeof ref.number === "number")
    return ref.number === 0 ? "/quran/introduction" : `/quran/appendices/${ref.number}`;
  return null;
}

export const libraryCredit = (work: Pick<LibraryEntry, "author" | "publisher">) =>
  work.author || work.publisher || "Author not yet confirmed";

/** An article of an issue, as `pnpm db ai:write contents` or an editor lists it in the work's meta. */
export interface LibraryArticle {
  title: string;
  author: string;
  page: number;
}

/** What an issue holds, where its meta lists its articles; none otherwise. */
export function libraryContents(meta: Row<"library_works">["meta"]): LibraryArticle[] {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return [];
  const list = (meta as Record<string, unknown>).contents;
  if (!Array.isArray(list)) return [];
  return list.flatMap((a) => {
    if (!a || typeof a !== "object") return [];
    const { title, author, page } = a as Record<string, unknown>;
    return typeof title === "string" && title && typeof page === "number"
      ? [{ title, author: typeof author === "string" ? author : "", page }]
      : [];
  });
}

export function libraryEditor(meta: Row<"library_works">["meta"]) {
  return meta && typeof meta === "object" && !Array.isArray(meta) && typeof meta.editor === "string"
    ? meta.editor
    : "";
}

/** The hosts a work's backups live on, as a reader knows them. */
const HOSTS: Record<string, string> = {
  "youtube.com": "YouTube",
  "youtu.be": "YouTube",
  "masjidtucson.org": "Masjid Tucson",
  "qurantalkblog.com": "Quran Talk Blog",
  "cdn.wikisubmission.org": "Alternative link",
};

/**
 * An address as a row shows it: no scheme, no `www.`, no trailing slash, decoded, and cut to a
 * line (an ellipsis after 64 characters), so `https://www.youtube.com/watch?v=abc` reads as
 * `youtube.com/watch?v=abc`.
 */
export function libraryAddress(url: string | null | undefined, limit = 64) {
  let tidy = (url ?? "")
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/$/, "");
  try {
    tidy = decodeURI(tidy);
  } catch {
    // Left encoded: a stray percent sign is still an address.
  }
  return tidy.length > limit ? `${tidy.slice(0, limit - 1).trimEnd()}\u2026` : tidy;
}

/** The host a link lives on as a reader knows it, or its bare hostname; empty for no address. */
export function libraryLinkHost(resource: Pick<Row<"library_resources">, "url">) {
  try {
    const host = new URL(resource.url ?? "").hostname.replace(/^www\./, "");
    return HOSTS[host] ?? host;
  } catch {
    return "";
  }
}

/**
 * What a link to where a work also lives is called: its own name where an editor gave it one,
 * else the host it lives on. An imported link's generic label gives way to the host.
 */
export function libraryLinkLabel(resource: Pick<Row<"library_resources">, "label" | "url">) {
  const generic = /^(original source|video|audio|pdf|youtube)$/i.test(resource.label);
  if (!generic && resource.label) return resource.label;
  return libraryLinkHost(resource) || resource.label;
}

/**
 * What the button to a work's first link says where the Library keeps no file of it: a video on
 * YouTube is watched there, any other video watched, a recording listened to, the rest its source.
 */
export function libraryLinkAction(resource: Pick<Row<"library_resources">, "kind" | "url">) {
  if (resource.kind === "video")
    return libraryLinkHost(resource) === "YouTube" ? "Watch on YouTube" : "Watch";
  return resource.kind === "audio" ? "Listen" : "Source";
}

const DOWNLOADS: Record<string, string> = {
  pdf: "Download the PDF",
  video: "Download the video",
  audio: "Download the recording",
  transcript: "Download the transcript",
  text: "Download the text",
};

/**
 * What a work's Download button says when it keeps more than one file: the kind of file, or its
 * own name when two are the same kind.
 */
export function libraryDownload(
  file: Pick<Row<"library_resources">, "id" | "kind" | "label">,
  kept: Array<Pick<Row<"library_resources">, "id" | "kind">>,
) {
  const twin = kept.some((other) => other.id !== file.id && other.kind === file.kind);
  return (twin && file.label ? `Download ${file.label}` : DOWNLOADS[file.kind]) ?? "Download";
}

/** The kinds of work dated by their month: an issue, a recording. */
const DATED_BY_MONTH: ReadonlyArray<string | null | undefined> = ["newsletter", "recording"];

/**
 * A publication date as a reader writes it, no finer than the record knows it. The Library keeps a
 * date known only to its month on the month's first day (an issue, a recording dated by its month)
 * and one known only to its year on its first day (a book), so those read "October 1989" and
 * "1982". An issue or a recording on January 1 is its month, "January 1990", since those are dated
 * by their month. An article's date is always its day, the first of a month included.
 */
export function libraryDate(day: string | null | undefined, format?: string | null) {
  if (!day) return "";
  const at = Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(at)) return day.slice(0, 4);
  if (format === "article" || day.slice(8, 10) !== "01") return longDay(day);
  if (day.slice(5, 7) === "01" && !DATED_BY_MONTH.includes(format)) return day.slice(0, 4);
  return new Date(at).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** A file's size in the units a reader knows. */
export function librarySize(bytes: number | null | undefined) {
  if (!bytes || bytes < 0) return "";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let at = 0;
  while (value >= 1024 && at < units.length - 1) {
    value /= 1024;
    at += 1;
  }
  return `${value >= 10 || at === 0 ? Math.round(value) : value.toFixed(1)} ${units[at]}`;
}

const MEDIA_NAMES: Record<string, string> = {
  "application/pdf": "PDF",
  "application/epub+zip": "EPUB",
  "audio/mpeg": "MP3",
  "audio/mp4": "M4A",
  "video/mp4": "MP4",
};

/** A file's type as a reader names it: PDF, MP3, or the bare subtype when it is not common. */
export const libraryMedia = (type: string | null | undefined) =>
  type ? (MEDIA_NAMES[type] ?? type.split("/").pop()?.toUpperCase() ?? "") : "";

/** The address of one page of a work read by its contents (`?at=`, its heading's position). */
export const entryHref = (slug: string, entry: { position: number }) =>
  `/library/work/${slug}?at=${entry.position}`;

/**
 * Where a cited page of a text read here begins: the page of the text holding the part at
 * `position` (`size` parts to a page, the first with no `?text=`), at the mark that names the
 * cited page (`page-N`, set by the work's prose).
 */
export const citedTextHref = (slug: string, cited: number, position: number, size: number) => {
  const textPage = Math.floor(position / size) + 1;
  return `/library/work/${slug}${textPage > 1 ? `?text=${textPage}` : ""}#page-${cited}`;
};

/** A file hosted here by its kind, as a work's source row and the works list name it. */
const HOSTED_KINDS: Record<string, string> = {
  pdf: "PDF",
  video: "Video",
  audio: "Audio",
  transcript: "Transcript",
  text: "Text",
};
export const hostedKind = (kind: string) => HOSTED_KINDS[kind] ?? "File";
