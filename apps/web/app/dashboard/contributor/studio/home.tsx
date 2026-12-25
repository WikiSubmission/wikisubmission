"use client";

import {
  Button,
  ButtonLink,
  Card,
  ChevronGlyph,
  EmptyState,
  GlyphButton,
  Grid,
  HStack,
  Pagination,
  PlusGlyph,
  Shelf as Row,
  Text,
  VStack,
} from "@ws/ui";
import { GLYPHS } from "../../../../components/studio/shelf-glyphs";
import { FEATURED, type Shelf, shelves as shelfNames, swapShelves } from "../../../../lib/studio";
import { Flow, FlowBody, FlowName, FlowPart, useFlow } from "../../_frame/flow";
import { SectionAdd } from "../../_frame/section-add";
import { useListSearch } from "../library/list-search";
import { orderShelves } from "./actions";
import { type Filters, featuredPage, homeHref } from "./links";
import { groupsOf, usePick } from "./pick";
import type { HomeRead, Shown } from "./reads";
import { CollectionTile, Stands, useChosen } from "./tiles";

type HomeProps = HomeRead & { filters: Filters; size: number };

/**
 * Studio: what is being added, then what there is, the newest files first and a shelf of
 * collections for each category. A category opens all of its collections by whose they are. Files
 * are added in a collection's page and nowhere else, so choosing one comes first.
 */
export function StudioHome(props: HomeProps) {
  return (
    // Each category is a page of its own, which comes in as one.
    <Flow key={props.filters.shelf}>
      <Home {...props} />
    </Flow>
  );
}

const lower = (s: string) => s.toLowerCase();

function Home({ order, any, featured, into, shelves, files, filters, size }: HomeProps) {
  const { editable, run } = useFlow();
  const { pick, start, menu } = usePick(into);
  const { tile, foot, setChosen } = useChosen(files);
  const { search, words, navigate } = useListSearch(filters.q, (q) =>
    homeHref({ ...filters, q, page: 1 }),
  );
  const { shelf } = filters;
  const sought = !!(filters.q || filters.state);
  const pages = sought ? Math.ceil(files.count / size) : 1;
  const found = shelves.flatMap((s) => s.collections);
  const tiles = (held: readonly Shown[]) =>
    held.map((c) => <CollectionTile key={c.id} held={c} state={filters.state} />);
  const grid = (held: readonly Shown[]) => (
    <Grid base={2} cols={3} lg={4} spacing="md">
      {tiles(held)}
    </Grid>
  );
  const groups = groupsOf(found);
  const mine = groups.some((g) => g.title === "Yours");
  return (
    <FlowBody
      name={
        shelf ? (
          <FlowName
            label="Category"
            value={shelfNames[shelf]}
            section={homeHref({ state: filters.state })}
          />
        ) : null
      }
    >
      {editable && !shelf ? <Start order={order} pick={pick} /> : null}
      {any || filters.q ? (
        // One line: what is looked for at its start, and where that stands at its end.
        <div className="flex flex-wrap items-center justify-between gap-sm">
          {search(shelf ? `Search ${lower(shelfNames[shelf])}` : "Search Studio")}
          <Stands
            state={filters.state}
            go={(state) => {
              setChosen([]);
              navigate(homeHref({ ...filters, q: words, state, page: 1 }));
            }}
          />
        </div>
      ) : null}
      {sought ? (
        <>
          {found.length && filters.page === 1 ? (
            <FlowPart title="Collections">{grid(found)}</FlowPart>
          ) : null}
          {files.files.length ? (
            <FlowPart title="Files">
              <Grid base={2} cols={3} lg={4} spacing="md">
                {files.files.map(tile)}
              </Grid>
            </FlowPart>
          ) : null}
          {found.length || files.files.length ? null : (
            <EmptyState>Nothing here matches.</EmptyState>
          )}
        </>
      ) : shelf ? (
        <>
          {editable && !mine ? (
            <FlowPart
              title="Yours"
              action={
                <Button onClick={() => start(shelf)}>
                  <PlusGlyph aria-hidden />
                  New collection
                </Button>
              }
            >
              {null}
            </FlowPart>
          ) : null}
          {groups.map((g) => (
            <FlowPart
              key={g.title}
              title={g.title}
              add={
                editable && g.title === "Yours" ? (
                  <SectionAdd label="New collection" onClick={() => start(shelf)} />
                ) : null
              }
            >
              {grid(g.held)}
            </FlowPart>
          ))}
          {groups.length || editable ? null : <EmptyState>Nothing is added yet.</EmptyState>}
        </>
      ) : (
        <>
          {files.files.length ? (
            <FlowPart title="Recent">
              <Row label="Recent">{files.files.map(tile)}</Row>
            </FlowPart>
          ) : null}
          {any ? (
            <FlowPart
              title={FEATURED}
              href={featuredPage()}
              action={
                editable && !featured.length ? (
                  <ButtonLink href={featuredPage()}>
                    <PlusGlyph aria-hidden />
                    Add to Featured
                  </ButtonLink>
                ) : null
              }
            >
              {featured.length ? (
                <Row label={FEATURED}>
                  {featured.map((f) =>
                    f.file ? (
                      tile(f.file)
                    ) : (
                      <CollectionTile key={f.id} held={f.held} state={null} />
                    ),
                  )}
                </Row>
              ) : null}
            </FlowPart>
          ) : null}
          {shelves.map((s, i) => (
            <FlowPart
              key={s.shelf}
              title={shelfNames[s.shelf]}
              href={homeHref({ shelf: s.shelf })}
              add={
                editable ? (
                  <HStack spacing="xs">
                    {([-1, 1] as const).map((step) => {
                      const next = shelves[i + step];
                      const label = `Move ${shelfNames[s.shelf]} ${step < 0 ? "up" : "down"}`;
                      return (
                        <GlyphButton
                          key={step}
                          disabled={!next}
                          title={label}
                          aria-label={label}
                          onClick={() => {
                            if (next)
                              void run(
                                orderShelves(swapShelves(order, s.shelf, next.shelf)),
                                "Category order saved",
                                () => orderShelves(order),
                              );
                          }}
                        >
                          <ChevronGlyph
                            direction="down"
                            className={step < 0 ? "rotate-180" : undefined}
                          />
                        </GlyphButton>
                      );
                    })}
                    <SectionAdd
                      label={`Add to ${lower(shelfNames[s.shelf])}`}
                      aria-haspopup="dialog"
                      onClick={(e) => pick(s.shelf, e.currentTarget, true)}
                    />
                  </HStack>
                ) : null
              }
            >
              <Row label={shelfNames[s.shelf]}>{tiles(s.collections)}</Row>
            </FlowPart>
          ))}
          {shelves.length ? null : <EmptyState>Nothing is added yet.</EmptyState>}
        </>
      )}
      {pages > 1 ? (
        <Pagination
          page={filters.page}
          pages={pages}
          previous={filters.page > 1 ? homeHref({ ...filters, page: filters.page - 1 }) : null}
          next={filters.page < pages ? homeHref({ ...filters, page: filters.page + 1 }) : null}
        />
      ) : null}
      {menu}
      {foot}
    </FlowBody>
  );
}

/** What is being added, asked before anything else: a category, and in it a collection. */
function Start({
  order,
  pick,
}: {
  order: Shelf[];
  pick: (shelf: Shelf, anchor: HTMLElement) => void;
}) {
  return (
    <Card className="rounded-sheet p-md">
      <VStack spacing="md">
        <Text as="h2" font="heading">
          What are you adding?
        </Text>
        <HStack role="group" aria-label="Category" spacing="xs" wrap>
          {order.map((shelf) => {
            const Glyph = GLYPHS[shelf];
            return (
              <Button
                key={shelf}
                aria-haspopup="dialog"
                onClick={(e) => pick(shelf, e.currentTarget)}
              >
                <Glyph aria-hidden />
                {shelfNames[shelf]}
              </Button>
            );
          })}
        </HStack>
      </VStack>
    </Card>
  );
}
