import { slug } from "../../_shared/contract/index.ts";
import { sha256Hex } from "../../_shared/hash.ts";
import type { Kind } from "./kinds.ts";
import type { DocumentInput, Source } from "./sources.ts";

/** A work's kind (`library_works.format`) by its source's kind, held to the kinds the readers know. */
const FORMAT: Record<Kind, string> = {
  quran: "scripture",
  appendix: "document",
  recording: "recording",
  newsletter: "newsletter",
  book: "book",
  post: "article",
  file: "document",
};
/** A shelf as the import names it: its section, and the series within it where there is one. */
type ShelfRef = { slug: string; title: string; position: number; sort: string };
const SECTIONS = {
  books: { slug: "books", title: "Books", position: 0, sort: "title" },
  archives: { slug: "archives", title: "Archives", position: 1, sort: "title" },
  community: { slug: "community", title: "Community", position: 2, sort: "title" },
  scripture: { slug: "scripture", title: "Scripture", position: 3, sort: "position" },
  documents: { slug: "documents", title: "Documents", position: 4, sort: "title" },
} satisfies Record<string, ShelfRef>;
const RECORDING_SERIES: Record<string, ShelfRef> = {
  audios: { slug: "audio", title: "Audio", position: 0, sort: "position" },
  sermons: { slug: "sermons", title: "Sermons", position: 1, sort: "date_asc" },
  programs: { slug: "programs", title: "Programs", position: 2, sort: "title" },
};
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * Where a work lives, its date, its place in a numbered series, and its title as that shelf
 * reads it: an archive's recordings drop the "Audio: #", "Sermon:" and "Program:" their source
 * gives them, since the series already says so, and a sermon takes the month it names as its date.
 */
export function shelving(kind: string, title: string, meta: Record<string, unknown>) {
  const date = (value: unknown) =>
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
  if (kind === "quran")
    return {
      shelf: {
        section: SECTIONS.scripture,
        series: { slug: "the-quran", title: "The Quran", position: 0, sort: "position" },
      },
      title,
      published_on: null,
      position: Number(meta.chapter) || null,
    };
  if (kind === "appendix")
    return {
      shelf: {
        section: SECTIONS.scripture,
        series: {
          slug: "introduction-and-appendices",
          title: "Introduction and appendices",
          position: 1,
          sort: "position",
        },
      },
      title,
      published_on: null,
      position: Number(meta.number ?? 0),
    };
  if (kind === "recording") {
    const series = RECORDING_SERIES[String(meta.category)] ?? {
      slug: "talks",
      title: "Talks",
      position: 3,
      sort: "title",
    };
    const audio = title.match(/^Audio:\s*#?(\d+)(.*)$/i);
    const sermon = title.match(/^Sermon:\s*(\d{4})\s+([A-Za-z]{3})/);
    const month = sermon ? MONTHS.indexOf((sermon[2] ?? "").toLowerCase()) : -1;
    return {
      shelf: { section: SECTIONS.archives, series },
      title: audio
        ? `Audio ${audio[1]}${audio[2]?.trimEnd() ?? ""}`
        : sermon && month >= 0
          ? `Sermon, ${MONTH_NAMES[month]} ${sermon[1]}`
          : title.replace(/^(Program|Sermon|Audio):\s*/i, ""),
      published_on:
        sermon && month >= 0 ? `${sermon[1]}-${String(month + 1).padStart(2, "0")}-01` : null,
      position: audio ? Number(audio[1]) : null,
    };
  }
  if (kind === "newsletter")
    return {
      shelf: {
        section: SECTIONS.archives,
        series: { slug: "newsletters", title: "Newsletters", position: 3, sort: "date_asc" },
      },
      title,
      published_on: date(meta.published),
      position: null,
    };
  if (kind === "post") {
    const blog =
      typeof meta.blog === "string" && meta.blog.trim() ? meta.blog.trim() : "Quran Talk";
    const name = /blog$/i.test(blog) ? blog : `${blog} Blog`;
    return {
      shelf: {
        section: SECTIONS.community,
        series: { slug: librarySlug(name), title: name, position: 0, sort: "date_desc" },
      },
      title,
      published_on: date(meta.published),
      position: null,
    };
  }
  if (kind === "book")
    return {
      shelf: { section: SECTIONS.books, series: null },
      title,
      published_on: date(meta.published),
      position: null,
    };
  return {
    shelf: { section: SECTIONS.documents, series: null },
    title,
    published_on: date(meta.published),
    position: null,
  };
}

/** A Library slug, split at an apostrophe as the database's `library_slug` is. */
const librarySlug = (value: string) => slug(value, 100, "split") || "work";

/** Use complete source material, never the overlapping generated passages. */
export async function catalogCandidate(
  source: Source,
  doc: DocumentInput,
  retain?: (artifact: {
    bytes: Uint8Array;
    name: string;
    kind: string;
    media_type: string;
  }) => Promise<{
    storage_path: string;
    file_hash: string;
    size_bytes: number;
    kind: string;
    media_type: string;
    label: string;
  }>,
) {
  if (!doc.material) throw new Error("This source has no full-text reader");
  const raw = await doc.material();
  const material = raw.filter((p) => typeof p.body === "string" && p.body.trim());
  // A page with no words is worth a look at the original; a moment of a transcript with none is a
  // pause or music, which a recording has in plenty.
  const missing = raw.filter((p) => !material.includes(p) && p.location_kind !== "time").length;
  const meta: Record<string, unknown> = {
    ...doc.meta,
    ...(missing ? { missing_text_parts: missing } : {}),
  };
  const domain =
    source.kind === "quran"
      ? { kind: "chapter", chapter: meta.chapter }
      : source.kind === "appendix"
        ? { kind: "document", key: doc.key, number: meta.number }
        : null;
  if (domain) Object.assign(meta, { domain_hash: await sha256Hex(JSON.stringify(material)) });
  const parts = domain ? [] : material.map((p, i) => ({ ...p, position: i }));
  const author =
    source.kind === "quran" || source.kind === "appendix" || source.kind === "recording"
      ? "Dr. Rashad Khalifa"
      : typeof meta.author === "string"
        ? meta.author
        : "";
  const retained = doc.artifact && retain ? await retain(await doc.artifact()) : null;
  const resources = [
    ...(retained ? [retained] : []),
    ...(doc.url
      ? [
          {
            kind: domain
              ? "domain"
              : source.kind === "book"
                ? "pdf"
                : source.kind === "recording"
                  ? "video"
                  : "original",
            url: doc.url,
            // A recording's link is a backup to the copy hosted here, named for where it lives.
            label: source.kind === "recording" ? "YouTube" : "Original source",
          },
        ]
      : []),
    ...(!retained && source.kind === "file" && typeof meta.path === "string"
      ? [
          {
            kind:
              meta.type === "pdf"
                ? "pdf"
                : ["srt", "vtt"].includes(String(meta.type))
                  ? "transcript"
                  : "text",
            storage_path: meta.path,
            label: doc.title,
          },
        ]
      : []),
  ];
  const placed = shelving(source.kind, doc.title, meta);
  const identity = {
    title: placed.title,
    author,
    publisher: typeof meta.publisher === "string" ? meta.publisher : "",
    description: typeof meta.note === "string" ? meta.note : "",
    format: FORMAT[source.kind as Kind] ?? "document",
    authority:
      source.kind === "quran"
        ? "scripture"
        : source.kind === "appendix" || source.kind === "recording" || /khalifa/i.test(author)
          ? "primary"
          : source.kind === "post"
            ? "secondary"
            : "unresolved",
    shelf: placed.shelf,
    published_on: placed.published_on,
    position: placed.position,
    meta,
    domain_ref: domain,
    resources,
  };
  // What the source said, hashed: an import with the same hash leaves the work as it is.
  const import_hash = await sha256Hex(JSON.stringify({ identity, material }));
  const slugKey = (await sha256Hex(`${source.id}:${doc.key}`)).slice(0, 16);
  return { ...identity, slug: `${librarySlug(placed.title)}-${slugKey}`, parts, import_hash };
}
