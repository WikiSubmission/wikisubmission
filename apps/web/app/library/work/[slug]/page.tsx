import {
  libraryCreditLine,
  libraryOutline,
  librarySection,
  libraryText,
  libraryWork,
  type Row,
} from "@ws/db";
import { SLUG } from "@ws/db/contract";
import {
  ArrowOutGlyph,
  ButtonLink,
  ChevronGlyph,
  ChipLink,
  Disclosure,
  DisclosureGroup,
  DownloadGlyph,
  Fact,
  Facts,
  HStack,
  List,
  Row as ListRow,
  Page,
  PageHeader,
  Text,
  VStack,
} from "@ws/ui";
import { notFound, redirect } from "next/navigation";
import { Fragment, Suspense } from "react";
import { BookmarkButton } from "../../../../components/bookmarks/bookmark-toggle";
import { WorkVisit } from "../../../../components/history/visits";
import { DockPages } from "../../../../components/library/dock-pages";
import { SharePage } from "../../../../components/share-page";
import { aiConfigured } from "../../../../lib/ai";
import { authClient } from "../../../../lib/auth/server";
import { workBySlug } from "../../../../lib/library";
import { fileHref } from "../../../../lib/library/files";
import {
  citedTextHref,
  entryHref,
  LIBRARY_AUTHORITY_LABELS,
  libraryContents,
  libraryDate,
  libraryDownload,
  libraryEditor,
  libraryFormat,
  libraryLinkAction,
  libraryLinkHost,
  libraryLinkLabel,
  libraryMedia,
  libraryReader,
  librarySize,
  workDescription,
} from "../../../../lib/library/labels";
import { metadataBase } from "../../../../lib/meta/base";
import { JsonLd } from "../../../../lib/meta/json-ld";
import { pageMeta } from "../../../../lib/meta/page-meta";
import { plainState, topicHref } from "../../../../lib/reader/href";
import { AskWork } from "../../ask-work";
import { WorkPlace } from "../../work-place";
import { Recording } from "./media";
import { PdfPages } from "./pdf-pages";
import { type Source, SourcesMenu } from "./sources";
import { ContentsList, WorkContents } from "./work-contents";
import { WorkProse } from "./work-prose";

type Resource = Row<"library_resources">;

type Props = {
  params: Promise<{ slug: string }>;
  /**
   * Where a citation points: `t`, a moment of a recording; `page`, a page of a PDF, which the
   * page's PDF opens at, or of an issue read here, whose text opens at that page; `part`, a paragraph of a text read here. `text` pages the text; `at`
   * opens one page of a work read by its contents, by its heading's position.
   */
  searchParams: Promise<{ text?: string; part?: string; t?: string; page?: string; at?: string }>;
};
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const { data } = await workBySlug(slug);
  return pageMeta({
    kind: "page",
    ...(data?.status === "unlisted" ? { index: false } : {}),
    title: data?.title ?? "Library work",
    ...(data?.title ? { shareTitle: `${data.title}, the WikiSubmission Library` } : {}),
    description: data
      ? workDescription(data)
      : "A work in the Library: its recording or file hosted here, its author credits, and where else it lives.",
    path: `/library/work/${slug}`,
    ...(data ? { image: { kind: "work" as const, slug } } : {}),
  });
}

/** How many paragraphs of a text read here one page shows. */
const TEXT_PAGE = 100;

// A key can come twice: `t` is a recording's moment and also the reader's language, which a verse
// sheet opened over the work writes beside it. The first whole number is the one meant here.
const whole = (value: string | string[] | undefined) => {
  for (const v of [value ?? []].flat()) {
    const n = Number(v);
    if (v !== "" && Number.isInteger(n) && n >= 0) return n;
  }
  return undefined;
};

/** The host a link lives on, for a backup's name. */
const PRIMARY_KINDS = ["video", "audio", "pdf"] as const;

export default async function WorkPage({ params, searchParams }: Props) {
  const { slug } = await params;
  if (!SLUG.test(slug)) notFound();
  // Read as a guest, so what is here at all is what is listed, or unlisted and named by this address.
  const db = await authClient(slug);
  const { data: w, error } = await workBySlug(slug);
  if (error) throw error;
  if (!w?.id) notFound();
  const link = w.status === "unlisted" ? w.id : undefined;
  const search = await searchParams;
  const part = whole(search.part);
  const textPage =
    part !== undefined ? Math.floor(part / TEXT_PAGE) + 1 : Math.max(1, whole(search.text) ?? 1);
  const [{ work: v, resources, topics, authors }, text, outline] = await Promise.all([
    libraryWork(db, w.id),
    libraryText(db, w.id, textPage, TEXT_PAGE),
    libraryOutline(db, w.id),
  ]);
  if (!v) notFound();

  // What the Library holds itself leads: a recording or a PDF kept here. A link to where the
  // work also lives is a backup, named for its host, in the menu at the end of the row.
  const kept = resources.filter((r) => r.storage_path);
  const hosted = kept.find((r) => r.kind === "video") ?? kept.find((r) => r.kind === "audio");
  const pdf = kept.find((r) => r.kind === "pdf");
  // A citation of a page of a PDF: the PDF opens on this page at that page.
  const cited = whole(search.page) || undefined;
  const links = resources
    .filter((r) => r.url?.startsWith("https://"))
    .sort((a, b) => rank(a) - rank(b));
  const reader = libraryReader(v.domain_ref);
  const shelfHref =
    w.section_slug === w.shelf_slug
      ? `/library/${w.section_slug}`
      : `/library/${w.section_slug}/${w.shelf_slug}`;
  const authority =
    v.authority && v.authority !== "unresolved"
      ? LIBRARY_AUTHORITY_LABELS[v.authority as keyof typeof LIBRARY_AUTHORITY_LABELS]
      : "";
  const away = (href: string) => ({ href, target: "_blank", rel: "noreferrer" }) as const;
  // A page of the text past its last (an old link, a hand-typed address) opens the last there is.
  if (!text.parts.length && text.pages > 0 && textPage > text.pages)
    redirect(text.pages > 1 ? `/library/work/${slug}?text=${text.pages}` : `/library/work/${slug}`);
  // The text read here, where it came from a page of prose: a post, an issue. A book's pages and
  // a recording's transcript stay in the Library for search and for SubmissionAI, but a reader
  // opens the book or plays the recording instead; an issue whose PDF the Library never got
  // (its publisher's index lacks it) reads from its pages here, since there is nothing to open.
  const first = text.parts[0]?.location_kind;
  const prose = text.parts.length > 0 && (first === "paragraph" || (first === "page" && !pdf));
  // A citation of a page of an issue with no PDF: the page's text is read here, so the address
  // becomes the one that holds it, the page of the text and the mark where that page begins.
  if (cited && !pdf && prose && first === "page") {
    const { data: at } = await db
      .from("library_text_parts")
      .select("position")
      .eq("work_id", w.id)
      .eq("page", String(cited))
      .order("position")
      .limit(1)
      .maybeSingle();
    if (at) redirect(citedTextHref(slug, cited, at.position, TEXT_PAGE));
  }
  // A long work whose import marked its contents (a GitBook) reads as GitBook does: its own page
  // lists the contents, and each page of it opens alone (`?at=`), a citation's part opening the
  // page that holds it.
  const outlined = prose && outline.length > 0;
  const at = whole(search.at) ?? part;
  const entry =
    outlined && at !== undefined
      ? (outline.filter((e) => e.position <= at).at(-1) ?? outline[0])
      : undefined;
  const index = entry ? outline.indexOf(entry) : -1;
  const before = index > 0 ? outline[index - 1] : undefined;
  const after = index >= 0 ? outline[index + 1] : undefined;
  const chapter =
    entry?.depth === 2 ? outline.slice(0, index).findLast((e) => e.depth === 1) : undefined;
  const section = entry
    ? (await librarySection(db, w.id, entry.position, after?.position ?? null)).filter(
        // The page's own heading stands as the page's title above.
        (p) => p.position !== entry.position,
      )
    : [];
  const articles = libraryContents(v.meta);
  const author = libraryCreditLine(authors);
  const credit = [author || v.publisher, libraryFormat(v.format)].filter(Boolean);
  const year = v.published_on?.slice(0, 4);
  // An article's lede is its byline: who, what and the day it was published, as a post leads;
  // the import's note ("An article published by ...") says less than that.
  const lede =
    v.format === "article"
      ? [...credit, libraryDate(v.published_on, v.format)].filter(Boolean).join(" · ")
      : v.description || [...credit, year].filter(Boolean).join(" · ");
  const file = (r: Resource, download = false) => fileHref(r, v.title, download, link);
  const origin = metadataBase().origin;
  const linkTo = (r: Resource) => {
    const url = r.url ?? "";
    // A recording's backup opens at the same moment, where the host can.
    if (r.kind === "video" && whole(search.t) !== undefined && /youtube\.com|youtu\.be/.test(url))
      return `${url}${url.includes("?") ? "&" : "?"}t=${whole(search.t)}s`;
    return url;
  };
  // Where the work also lives, behind the row's three dots: the recording's own host first.
  const source = (r: Resource): Source => {
    const label = libraryLinkLabel(r);
    const host = libraryLinkHost(r);
    return { href: linkTo(r), label, host: host && host !== label ? host : undefined };
  };
  // Kept to come back to, beside the ways to ask about it.
  const bookmark = <BookmarkButton target={{ kind: "work", ref: slug }} />;
  // Its address shared, as the app's toolbar shares a work.
  const share = <SharePage path={`/library/work/${slug}`} title={v.title} />;
  // A download, never a navigation: a plain link to the file is one until its answer says it is an
  // attachment, and starting one stops the page's loads in flight, the player's stream among them,
  // which then would not play again until the page was reloaded.
  const downloads = kept.map((r) => (
    <ButtonLink key={r.id} href={file(r, true)} download>
      <DownloadGlyph aria-hidden />
      {kept.length === 1 ? "Download" : libraryDownload(r, kept)}
    </ButtonLink>
  ));

  // Where nothing is played or drawn here (a work read in the Quran reader, one read as text or
  // only linked), its ways in stand under the title rather than after the header's gap.
  const actions = reader ? (
    <HStack wrap>
      <ButtonLink variant="primary" href={reader}>
        Read in the Quran reader
      </ButtonLink>
      {w.ai_allowed && aiConfigured ? <AskWork work={w.id} title={v.title} /> : null}
      {bookmark}
      {share}
      {downloads}
      <SourcesMenu sources={links.map(source)} />
    </HStack>
  ) : !hosted && !pdf ? (
    <HStack wrap>
      {links[0] ? (
        <ButtonLink variant="primary" {...away(linkTo(links[0]))}>
          {libraryLinkAction(links[0])}
          <ArrowOutGlyph aria-hidden />
        </ButtonLink>
      ) : null}
      {w.ai_allowed && aiConfigured ? <AskWork work={w.id} title={v.title} /> : null}
      {bookmark}
      {share}
      {downloads}
      <SourcesMenu sources={links.slice(1).map(source)} />
    </HStack>
  ) : null;

  return (
    <Page
      header={
        // The work's column, as its text below keeps: a long title wraps there rather than running
        // the page's width past the lede and the text.
        <VStack spacing="md" alignment="leading" width="narrow">
          {entry ? (
            // A page of the work opens beneath the work, as a page of a GitBook beneath its book.
            <>
              <ButtonLink href={`/library/work/${slug}`} variant="glass">
                <ChevronGlyph direction="back" aria-hidden />
                {v.title}
              </ButtonLink>
              <PageHeader title={entry.title} lede={chapter?.title} />
              <WorkContents slug={slug} outline={outline} current={entry} />
            </>
          ) : (
            <>
              <ButtonLink href={shelfHref} variant="glass">
                <ChevronGlyph direction="back" aria-hidden />
                {w.shelf_title ?? "Library"}
              </ButtonLink>
              <PageHeader title={v.title} lede={lede} />
              {actions}
              {/* Its topics close the head, each the way to its page, as the apps set them:
                  chips say what they are, so they carry no title. */}
              {topics.length ? (
                <HStack wrap spacing="xs" role="group" aria-label="Topics">
                  {topics.map((t) => (
                    <ChipLink key={t.id} href={topicHref(plainState, t.slug)}>
                      {t.title}
                    </ChipLink>
                  ))}
                </HStack>
              ) : null}
            </>
          )}
        </VStack>
      }
      backdrop="shelves"
    >
      <WorkPlace section={w.section_slug ?? ""} />
      {/* Kept in the reader's history once it has held them; it reads the page or moment from the
          address, and the page of the text read here from the page. */}
      <Suspense fallback={null}>
        <WorkVisit
          slug={slug}
          pages={prose && !entry ? { page: text.page, of: text.pages } : undefined}
        />
      </Suspense>
      <JsonLd
        page={{
          kind: "page",
          title: v.title,
          description: workDescription(w),
          path: `/library/work/${slug}`,
        }}
      />
      <VStack spacing="xl">
        <VStack spacing="lg">
          {entry || actions ? null : hosted ? (
            <VStack spacing="md">
              <Recording
                id={w.id}
                slug={slug}
                title={v.title}
                credit={author || v.publisher || libraryFormat(v.format)}
                src={file(hosted)}
                video={hosted.kind === "video"}
                start={whole(search.t)}
              />
              <HStack wrap>
                {w.ai_allowed && aiConfigured ? <AskWork work={w.id} title={v.title} /> : null}
                {bookmark}
                {share}
                {downloads}
                <SourcesMenu sources={links.map(source)} />
              </HStack>
            </VStack>
          ) : pdf ? (
            // The reader's own measure, so the row under it wraps at the reader's edge.
            <VStack spacing="md" width="reading">
              <PdfPages src={file(pdf)} title={v.title} start={cited} size={pdf.size_bytes} />
              <HStack wrap>
                <ButtonLink
                  variant="primary"
                  {...away(`${file(pdf)}${cited ? `#page=${cited}` : ""}`)}
                >
                  Open the PDF
                  <ArrowOutGlyph aria-hidden />
                </ButtonLink>
                {w.ai_allowed && aiConfigured ? <AskWork work={w.id} title={v.title} /> : null}
                {bookmark}
                {share}
                {downloads}
                <SourcesMenu sources={links.map(source)} />
              </HStack>
            </VStack>
          ) : null}
          {/* What an issue holds, where its meta lists its articles: each the way to its page by
              `?page=`, which the PDF kept here turns to, and which, for an issue read from its
              pages here, opens the page of the text that holds it (`citedTextHref`). */}
          {articles.length ? (
            <VStack as="section" width="reading" spacing="sm" aria-labelledby="work-contents">
              <Text as="h2" id="work-contents" font="heading">
                In this issue
              </Text>
              <List as="ol">
                {articles.map((a) => (
                  <li key={`${a.page} ${a.title}`}>
                    <ListRow
                      href={`/library/work/${slug}?page=${a.page}`}
                      title={a.title}
                      meta={a.author || undefined}
                      trailing={
                        <Text as="span" font="subhead" color="tertiary" className="tabular-nums">
                          Page {a.page}
                        </Text>
                      }
                      wrap
                    />
                  </li>
                ))}
              </List>
            </VStack>
          ) : null}
          {outlined && !entry ? (
            <VStack width="narrow">
              <ContentsList slug={slug} outline={outline} />
            </VStack>
          ) : entry ? (
            <VStack
              as="section"
              spacing="md"
              aria-label="Text"
              id="work-text"
              className="under-bars"
            >
              <WorkProse parts={section} />
              <DockPages
                page={index + 1}
                pages={outline.length}
                previousHref={before ? entryHref(slug, before) : undefined}
                nextHref={after ? entryHref(slug, after) : undefined}
                previousLabel={before?.title}
                nextLabel={after?.title}
              />
            </VStack>
          ) : prose ? (
            <VStack
              as="section"
              spacing="md"
              aria-label="Text"
              id="work-text"
              className="under-bars"
            >
              <WorkProse parts={text.parts} />
              <DockPages
                page={text.page}
                pages={text.pages}
                previousHref={
                  text.page > 1 ? `/library/work/${slug}?text=${text.page - 1}` : undefined
                }
                nextHref={
                  text.page < text.pages ? `/library/work/${slug}?text=${text.page + 1}` : undefined
                }
              />
            </VStack>
          ) : null}
          {/* What the Library knows of the work, folded, as the identifiers are: a reader came
              for the work, and a correction opens what it needs. Beneath the text where the
              work is read here, so a post reads as a post. */}
          <VStack width="reading">
            <DisclosureGroup>
              <Disclosure summary={<Text font="label">About this work</Text>}>
                <Facts label="About this work">
                  <Fact name="Kind">{libraryFormat(v.format)}</Fact>
                  {author ? (
                    <Fact name={authors.every((a) => a.role === "author") ? "Author" : "Credits"}>
                      {author}
                    </Fact>
                  ) : null}
                  {libraryEditor(v.meta) ? (
                    <Fact name="Editor">{libraryEditor(v.meta)}</Fact>
                  ) : null}
                  {v.publisher ? <Fact name="Publisher">{v.publisher}</Fact> : null}
                  {v.published_on ? (
                    <Fact name="Published">{libraryDate(v.published_on, v.format)}</Fact>
                  ) : null}
                  <Fact name="Collection" href={shelfHref}>
                    {w.shelf_title}
                  </Fact>
                  {authority ? <Fact name="Standing">{authority}</Fact> : null}
                  {kept.map((r) => (
                    <Fact key={r.id} name={kept.length > 1 && r.label ? r.label : "File"}>
                      {[libraryMedia(r.media_type), librarySize(r.size_bytes)]
                        .filter(Boolean)
                        .join(", ")}
                    </Fact>
                  ))}
                </Facts>
              </Disclosure>
              {/* The identifiers a citation, a backup or a correction names the work by. */}
              <Disclosure summary={<Text font="label">Identifiers</Text>}>
                <Facts label="Identifiers">
                  <Fact name="Address">{`${origin}/library/work/${slug}`}</Fact>
                  <Fact name="ID">{w.id}</Fact>
                  {kept.map((r) => {
                    // Named for the file where the work keeps more than one.
                    const named = kept.length > 1 && r.label ? `${r.label}, ` : "";
                    return (
                      <Fragment key={r.id}>
                        <Fact name={named ? `${named}address` : "File address"}>
                          {`${origin}${file(r)}`}
                        </Fact>
                        {r.file_hash ? <Fact name={`${named}SHA-256`}>{r.file_hash}</Fact> : null}
                      </Fragment>
                    );
                  })}
                </Facts>
              </Disclosure>
            </DisclosureGroup>
          </VStack>
        </VStack>
      </VStack>
    </Page>
  );
}

/** Backups in the order a reader would try them: the recording's own host first, then pages. */
const rank = (r: Resource) =>
  PRIMARY_KINDS.includes(r.kind as (typeof PRIMARY_KINDS)[number]) ? 0 : 1;
