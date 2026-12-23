import {
  BookGlyph,
  ButtonLink,
  ChevronGlyph,
  ChipGroup,
  ChipLink,
  OrganizationGlyph,
  Page,
  PageHeader,
  SparkleGlyph,
  Text,
  VStack,
} from "@ws/ui";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AskPrompt } from "../../../components/ask-prompt";
import { DockPages } from "../../../components/library/dock-pages";
import { blocksOf, cardsIn, spansOf } from "../../../components/reader-sheets/ai-markup";
import { AiText, inline, notesOf } from "../../../components/reader-sheets/ai-text";
import { AI_CAVEAT } from "../../../content/assistant";
import type { AiAnswer } from "../../../lib/ai";
import { JsonLd } from "../../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../../lib/meta/page-meta";
import { getCardVerses } from "../../../lib/quran";
import {
  getTopic,
  getTopicsOrNone,
  readTopic,
  type TopicSummary,
  topicPage,
} from "../../../lib/quran/topics";
import { plainState, readerStateFrom, topicHref, topicsHref } from "../../../lib/reader/href";
import { quranQuery, type RawQuery } from "../../../lib/reader/params";
import { FigureAccount } from "./figure-head";
import { Positions, setOf } from "./positions";
import { TopicParts } from "./topic-parts";
import type { TopicTab } from "./topic-tabs";
import { Works } from "./works";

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
  { slug, title, kind }: TopicSummary,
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
        : `${title} in the Quran, and in the Library: ${library}.`,
    path: topicHref(plainState, slug),
    image: { kind: "topic", slug },
    breadcrumbs: [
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
 * One topic, the same page for a Library topic, a theme and a figure, under the site's header: the
 * way back to every topic, its name, and the account's first paragraph as the line beneath, which
 * the Overview then goes on from. Its parts are tabs beneath (topic-tabs.tsx), each only where it holds something, each an address
 * (`?view=`). Overview: the account written from the whole library, its verses standing in it as
 * cards where it speaks of them, or where a topic has none yet what the Library teaches on it
 * from its approved entry, then the way into SubmissionAI (an address still asking for Verses,
 * once a part of their own, opens here).
 * Library: the statements its works make on it, with the words that establish each,
 * open beneath each work (positions.tsx), under one line that they are to be verified. Works:
 * every work filed under it, the ones most about it first, each a card with what it has to do with
 * the topic (works.tsx). Both narrow by kind of work with chips (`?of=`), which stand against the
 * cards they narrow, fifty a page with the way on at the foot. It opens on the first part it has.
 */
export default async function TopicPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const query = await searchParams;
  // The page in one read (`library_topic`), so each tab stands for what it holds now and says how
  // much: the counts the directory caches for a day can run ahead of or behind it.
  const [topic, every] = await Promise.all([readTopic(slug), getTopicsOrNone()]);
  if (!topic) notFound();
  const settings = quranQuery(query);
  const state = readerStateFrom(settings);
  // The passages were a part of their own; an address kept from then opens the overview.
  const asked = query.view === "verses" ? "overview" : String(query.view ?? "");
  const of = typeof query.of === "string" ? query.of : "";
  const page = Math.max(1, Number(query.page) || 1);
  const { entry, account } = topic;
  // An overview is what is kept: the account, written ahead from the whole library for a theme, a
  // figure or a Library topic (the library run, `ai/library/accounts.ts`, and `ai:write
  // accounts`), or, where a topic has none yet, its approved entry. A page never writes one.
  // The header is the same on every part, so nothing moves as a reader goes between them.
  const told = opening(account?.text ?? entry?.entry ?? "");
  const notes = notesOf((account?.sources ?? []) as AiAnswer["sources"]);
  const counts: Record<View, number | undefined> = {
    overview: undefined,
    library: topic.positions.length,
    works: topic.works.length,
  };
  const has: Record<View, boolean> = {
    overview: Boolean(told.rest || account),
    library: topic.positions.length > 0,
    works: topic.works.length > 0,
  };
  const views = VIEWS.filter((v) => has[v]);
  const view: View = views.find((v) => v === asked) ?? views[0] ?? "library";
  // The verses the account shows as cards, read here so each card is sent with its words.
  const verses =
    view === "overview" && account ? await getCardVerses(cardsIn(told.rest), state.primary) : {};

  const here = topicHref(state, slug);
  const link = (to: { view?: View; of?: string | undefined; page?: number }) => {
    const extra = new URLSearchParams();
    if (to.view && to.view !== views[0]) extra.set("view", to.view);
    if (to.of) extra.set("of", to.of);
    if (to.page && to.page > 1) extra.set("page", String(to.page));
    const q = extra.toString();
    return q ? `${here}${here.includes("?") ? "&" : "?"}${q}` : here;
  };

  // What the part lists, narrowed and paged alike: the page and the kind are the part shown's.
  const said = topicPage(topic.positions, (p) => p.work.format, page, of || undefined);
  const filed = topicPage(topic.works, (w) => w.format, page, of || undefined);
  const steps = (part: View, { page: at, pages }: { page: number; pages: number }) => (
    <DockPages
      page={at}
      pages={pages}
      previousHref={at > 1 ? link({ view: part, of, page: at - 1 }) : undefined}
      nextHref={at < pages ? link({ view: part, of, page: at + 1 }) : undefined}
    />
  );
  const meta = metaFor(
    {
      ...topic,
      positions: said.total,
      works: filed.total,
      passages: topic.passages.length,
    },
    said.total,
    filed.total,
  );
  const tabs: TopicTab[] = views.map((v) => ({
    id: v,
    label: LABELS[v],
    icon: ICONS[v],
    count: counts[v],
    href: link({ view: v }),
  }));
  return (
    <Page
      header={
        // The one column its header and its parts keep, so the two start and end together.
        <VStack spacing="md" alignment="leading" width="narrow">
          <ButtonLink href={topicsHref(state)} variant="glass">
            <ChevronGlyph direction="back" aria-hidden />
            All topics
          </ButtonLink>
          <PageHeader
            title={topic.title}
            lede={told.first ? inline(spansOf(told.first), state, notes) : undefined}
          />
        </VStack>
      }
      backdrop="meridians"
    >
      <JsonLd page={meta} />
      <TopicParts
        title={topic.title}
        back={topicsHref(state)}
        tabs={tabs}
        selected={view}
        topics={every.map((t) => ({ title: t.title, href: topicHref(state, t.slug) }))}
      >
        {view === "overview" ? (
          <VStack spacing="xl">
            {account ? (
              <FigureAccount
                account={{
                  text: told.rest,
                  sources: account.sources as AiAnswer["sources"],
                  useful: true,
                }}
                state={state}
                verses={verses}
              />
            ) : null}
            {/* The entry only until the topic has an account, set as one is, its verses linked. */}
            {entry && !account ? <AiText text={told.rest} state={state} /> : null}
            {/* Then the way to ask further, where the passages once stood. */}
            <AskPrompt />
          </VStack>
        ) : null}
        {view === "library" ? (
          <VStack spacing="md">
            <Text font="caption" color="secondary">
              {inline(spansOf(AI_CAVEAT), state)}
            </Text>
            <VStack spacing="sm">
              <KindChips
                total={said.total}
                kinds={said.kinds}
                chosen={of}
                href={(format) => link({ view: "library", of: format })}
              />
              <Positions positions={said.items} state={state} />
            </VStack>
            {steps("library", said)}
          </VStack>
        ) : null}
        {view === "works" ? (
          <VStack spacing="sm">
            <KindChips
              total={filed.total}
              kinds={filed.kinds}
              chosen={of}
              href={(format) => link({ view: "works", of: format })}
            />
            <Works works={filed.items} />
            {steps("works", filed)}
          </VStack>
        ) : null}
      </TopicParts>
    </Page>
  );
}

/**
 * An account's first paragraph, which the header says, and the rest, which the Overview goes on
 * with. One that opens on a heading or a list has nothing for the header, and reads whole.
 */
function opening(text: string): { first: string; rest: string } {
  const [head = "", ...after] = text.trim().split(/\n\s*\n/);
  const [only, more] = blocksOf(head);
  return only?.kind === "paragraph" && !more
    ? { first: only.text, rest: after.join("\n\n") }
    : { first: "", rest: text };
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
