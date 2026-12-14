import { parseVerseRefs, TRANSLATIONS } from "@ws/quran";
import { PageSheetActions } from "@ws/reader";
import {
  BookGlyph,
  ChipGroup,
  ChipLink,
  GlyphLink,
  List,
  ListGlyph,
  OrganizationGlyph,
  Row,
  Shell,
  SparkleGlyph,
  Text,
  VStack,
} from "@ws/ui";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { DockPages } from "../../../../components/library/dock-pages";
import { Passages } from "../../../../components/reader/passages";
import { ResultsMenu } from "../../../../components/reader/results-menu";
import { AiText } from "../../../../components/reader-sheets/ai-text";
import type { AiAnswer } from "../../../../lib/ai";
import { JsonLd } from "../../../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../../../lib/meta/page-meta";
import { alsoFrom, getPassages, translationFrom } from "../../../../lib/quran";
import {
  getTopic,
  readTopic,
  TOPIC_FORMATS,
  type TopicSummary,
  topicPage,
} from "../../../../lib/quran/topics";
import {
  BASE,
  type Place,
  plainState,
  readerStateFrom,
  topicHref,
  topicsHref,
} from "../../../../lib/reader/href";
import { quranQuery, type RawQuery } from "../../../../lib/reader/params";
import { QuranFrame } from "../../_shell/frame";
import { FigureAccount } from "./figure-head";
import { Positions, setOf } from "./positions";
import { type TopicTab, TopicTabs } from "./topic-tabs";

/** A topic's parts, in the order its tabs stand. */
const VIEWS = ["overview", "library", "works"] as const;
type View = (typeof VIEWS)[number];
const LABELS: Record<View, string> = {
  overview: "Overview",
  library: "Library",
  works: "Works",
};
/** Each part's glyph on its tab: the overview's sparkle, the Library's hall, a work's book. */
const ICONS: Record<View, ReactNode> = {
  overview: <SparkleGlyph />,
  library: <OrganizationGlyph />,
  works: <BookGlyph />,
};

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<RawQuery> };

export const dynamic = "force-dynamic";

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const metaFor = (
  { slug, title, kind, passages }: TopicSummary,
  positions: number,
  works: number,
): PageMeta => {
  // The name once, so a long one still leaves the line under its limit.
  const library = `${count(positions, "statement", "statements")} and ${count(works, "work", "works")}`;
  return {
    kind: "page",
    // A topic by its name alone; a theme or a figure says it is the Quran's.
    title: kind === "topic" ? title : `${title} in the Quran`,
    description:
      kind === "topic"
        ? `What the Library teaches on ${title}: ${library}, each statement with the words that establish it.`
        : `${title} in the Quran, in ${count(passages, "passage", "passages")}, and in the Library: ${library}.`,
    path: topicHref(plainState, slug),
    image: { kind: "topic", slug },
    breadcrumbs: [
      ["Quran", BASE],
      ["Topics", topicsHref(plainState)],
      [title, topicHref(plainState, slug)],
    ],
  };
};

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const topic = await getTopic(slug);
  return pageMeta(
    topic
      ? metaFor(topic, topic.positions, topic.works)
      : {
          kind: "page",
          title: "Topic",
          description: "A topic of the Library.",
          path: topicHref(plainState, slug),
        },
  );
}

/**
 * One topic, in the sheet, which names it, as the same page for a Library topic, a theme and a
 * figure, with no picture of it: its parts as tabs in the
 * sheet's second row (topic-tabs.tsx), each only where it holds something, each an address
 * (`?view=`). Overview: the account written from the whole library, or where a topic has none yet
 * what the Library teaches on it from its approved entry, then a theme's or a figure's passages, read as in the book
 * (once a part of their own, Verses, which an address still asking for opens here).
 * Library: the statements its works make on it, with the words that establish each,
 * open beneath each work (positions.tsx), narrowed by kind of work with chips (`?of=`), fifty a
 * page with the way on at the foot. Works: every work filed under it, a row each, as the Library
 * lists them. It opens on the first part it has.
 */
export default async function TopicPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const query = await searchParams;
  // The page in one read (`library_topic`), so each tab stands for what it holds now and says how
  // much: the counts the directory caches for a day can run ahead of or behind it.
  const topic = await readTopic(slug);
  if (!topic) notFound();
  const settings = quranQuery(query);
  const state = readerStateFrom(settings, { kind: "topic", slug });
  const translation = translationFrom(settings.t);
  // The passages were a part of their own; an address kept from then opens the overview.
  const asked = query.view === "verses" ? "overview" : String(query.view ?? "");
  const of = typeof query.of === "string" ? query.of : "";
  const page = Math.max(1, Number(query.page) || 1);
  const { entry, account } = topic;
  // The page and the kind apply to the statements whichever part is asked, since Library's own
  // links leave `view` out where it is the first part; the counts and the works are whole.
  const held = { ...topicPage(topic.positions, page, of || undefined), works: topic.works };
  const passages = topic.passages.flatMap((r) => parseVerseRefs(r) ?? []);
  const verseTotal = passages.reduce((n, r) => n + ("from" in r ? r.to - r.from + 1 : 1), 0);
  // An overview is what is kept: the account, written ahead from the whole library for a theme, a
  // figure or a Library topic (the library run, `ai/library/accounts.ts`, and `ai:write
  // accounts`), or, where a topic has none yet, its approved entry. A page never writes one.
  const counts: Record<View, number | undefined> = {
    overview: undefined,
    library: held.total,
    works: held.works.length,
  };
  const has: Record<View, boolean> = {
    overview: Boolean(entry || account || verseTotal > 0),
    library: held.total > 0,
    works: held.works.length > 0,
  };
  const views = VIEWS.filter((v) => has[v]);
  const view: View = views.find((v) => v === asked) ?? views[0] ?? "library";

  const here = topicHref(state, slug);
  const link = (to: { view?: View; of?: string | undefined; page?: number }) => {
    const extra = new URLSearchParams();
    if (to.view && to.view !== views[0]) extra.set("view", to.view);
    if (to.of) extra.set("of", to.of);
    if (to.page && to.page > 1) extra.set("page", String(to.page));
    const q = extra.toString();
    return q ? `${here}${here.includes("?") ? "&" : "?"}${q}` : here;
  };

  const read =
    view === "overview" && passages.length
      ? await getPassages(passages, translation, alsoFrom(settings.also, translation))
      : null;
  // The works filed under it, narrowed by kind as the statements are.
  const workKinds = kindsOf(held.works);
  const works = view === "works" && of ? held.works.filter((w) => w.format === of) : held.works;
  const meta = metaFor(
    { ...topic, positions: held.total, works: topic.works.length, passages: topic.passages.length },
    held.total,
    topic.works.length,
  );
  const tabs: TopicTab[] = views.map((v) => ({
    id: v,
    label: LABELS[v],
    icon: ICONS[v],
    count: counts[v],
    href: link({ view: v }),
  }));
  const place: Place = { kind: "document", title: topic.title };
  return (
    <QuranFrame state={state} place={place}>
      <JsonLd page={meta} />
      {/* The passages read in the reader's languages, chosen from the sheet's menu as results are. */}
      {read ? <ResultsMenu state={state} place={place} verses /> : null}
      <TopicTabs tabs={tabs} selected={view} />
      {/* Every topic, to go on to another, as the app's list button in a topic's toolbar. */}
      <PageSheetActions>
        <GlyphLink
          href={topicsHref(plainState)}
          variant="glass"
          aria-label="All topics"
          className="pointer-events-auto"
        >
          <ListGlyph />
        </GlyphLink>
      </PageSheetActions>
      <Shell width="narrow" className="pt-sm pb-lg">
        {/* The sheet's bar names the topic; the heading stays for a screen reader. */}
        <Text as="h1" font="title" className="sr-only">
          {topic.title}
        </Text>
        {view === "overview" ? (
          <VStack spacing="xl">
            {account ? (
              <FigureAccount
                account={{
                  text: account.text,
                  sources: account.sources as AiAnswer["sources"],
                  useful: true,
                }}
                state={state}
              />
            ) : null}
            {/* The entry only until the topic has an account, set as one is, its verses linked. */}
            {entry && !account ? <AiText text={entry.entry} state={state} /> : null}
            {/* Then what the Quran says of it, after what is said about it. */}
            {read ? (
              <VStack as="section" spacing="md" aria-labelledby="topic-verses">
                {account || entry ? (
                  <Text as="h2" id="topic-verses" font="heading">
                    Verses
                  </Text>
                ) : (
                  <Text as="h2" id="topic-verses" font="heading" className="sr-only">
                    Verses
                  </Text>
                )}
                <Passages
                  refs={passages}
                  readings={read.readings}
                  notes={read.notes}
                  state={state}
                  dir={TRANSLATIONS[translation].dir}
                  lang={TRANSLATIONS[translation].lang}
                />
              </VStack>
            ) : null}
          </VStack>
        ) : null}
        {view === "library" ? (
          <VStack spacing="lg">
            <KindChips
              total={held.total}
              kinds={held.formats}
              chosen={of}
              href={(format) => link({ view: "library", of: format })}
            />
            <Positions positions={held.positions} state={state} />
            <DockPages
              page={held.page}
              pages={held.pages}
              previousHref={
                held.page > 1 ? link({ view: "library", of, page: held.page - 1 }) : undefined
              }
              nextHref={
                held.page < held.pages
                  ? link({ view: "library", of, page: held.page + 1 })
                  : undefined
              }
            />
          </VStack>
        ) : null}
        {view === "works" ? (
          <VStack spacing="lg">
            <KindChips
              total={held.works.length}
              kinds={workKinds}
              chosen={of}
              href={(format) => link({ view: "works", of: format })}
            />
            <List as="ul">
              {works.map((w) => (
                <li key={w.id}>
                  <Row
                    href={`/library/work/${w.slug}`}
                    title={w.title}
                    meta={w.author || undefined}
                    wrap
                  />
                </li>
              ))}
            </List>
          </VStack>
        ) : null}
      </Shell>
    </QuranFrame>
  );
}

/** How many of each kind of work there are, in the order kinds lead in (TOPIC_FORMATS). */
function kindsOf(works: Array<{ format: string }>) {
  const counts = new Map<string, number>();
  for (const w of works) counts.set(w.format, (counts.get(w.format) ?? 0) + 1);
  const rank = (f: string) => {
    const at = (TOPIC_FORMATS as readonly string[]).indexOf(f);
    return at < 0 ? TOPIC_FORMATS.length : at;
  };
  return [...counts]
    .map(([format, count]) => ({ format, count }))
    .sort((a, b) => rank(a.format) - rank(b.format));
}

/**
 * A part's kinds of work as chips, All first and chosen by default, each with how many it holds in
 * the chip's own ink, a step back, so it reads on a chosen chip as on any other; nothing where
 * there is one kind alone.
 */
function KindChips({
  total,
  kinds,
  chosen,
  href,
}: {
  total: number;
  kinds: Array<{ format: string; count: number }>;
  chosen: string;
  href: (format?: string) => string;
}) {
  if (kinds.length < 2) return null;
  return (
    <ChipGroup label="Kinds of work" scroll>
      <ChipLink href={href()} selected={!chosen}>
        All <span className="tabular-nums opacity-60">{total}</span>
      </ChipLink>
      {kinds.map((k) => (
        <ChipLink key={k.format} href={href(k.format)} selected={chosen === k.format}>
          {setOf(k.format).title} <span className="tabular-nums opacity-60">{k.count}</span>
        </ChipLink>
      ))}
    </ChipGroup>
  );
}
