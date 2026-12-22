"use client";

import {
  ButtonLink,
  Chip,
  ChipGroup,
  clock,
  HStack,
  Pill,
  PlusGlyph,
  Table,
  TableRow,
  Text,
  VStack,
} from "@ws/ui";
import { toolById } from "../../../../lib/dashboard/tools";
import { dayOf } from "../../../../lib/format";
import { DashboardSearch } from "../../_frame/dashboard-search";
import { EditOnly } from "../../_frame/edit-access";
import { useListAddress } from "../../_frame/list-address";
import { TrailAside } from "../../_frame/tool-panel";
import { ranked, useOrder } from "../../_frame/use-order";

/** A track as the list takes it, made ready on the server. */
export interface TrackRow {
  id: string;
  href: string;
  title: string;
  credit: string;
  genre: string;
  /** The day it came out, YYYY-MM-DD, or null while it has none. */
  released: string | null;
  /** Its length in seconds, or null while it has no recording. */
  seconds: number | null;
  published: boolean;
  featured: boolean;
  /** What it still lacks before listeners may hear it, in words: "Recording", "Rights". */
  needs: string[];
}

const NARROWINGS = [
  { id: "unpublished", label: "Not live", holds: (t: TrackRow) => !t.published },
  { id: "blocked", label: "Incomplete", holds: (t: TrackRow) => t.needs.length > 0 },
] as const;

/** Where each heading's first press leads: the title from A, a date or a length most first. */
const LEADS = { title: "ascending", released: "descending", length: "descending" } as const;

/*
 * What each heading ranks by. A track with nothing to rank by (no date, no recording) gives null,
 * so it stays last in either direction, and ties keep the added order.
 */
const BY = {
  title: (t: TrackRow) => t.title,
  released: (t: TrackRow) => t.released || null,
  length: (t: TrackRow) => t.seconds,
};

/** What a track still needs, said once for its pill. */
const needsLine = (t: TrackRow) => `Needs ${t.needs.join(", ").toLowerCase()}`;

/**
 * Every track, the latest added first until a heading ranks them, found and narrowed in place: a
 * field finds a title or an artist, and chips narrow the list to the tracks not live and the
 * incomplete ones, each chip with how many there are and gone when there are none, so a list with
 * nothing waiting shows every track and no chips. Track, Released and Length rank the list (a
 * second press reverses it, a third gives back the added order), the field and the chip staying
 * as they are; the address keeps both. A row is the track with who it is by, its genre, when it came out and its length;
 * after its title, quiet, stand Featured and one mark of what keeps it off the site: what it still
 * needs, or Not live where it needs nothing. A live track carries no other mark. The way to add
 * one is the page's own action, at the head beside its name, as every list's is: Add track, the one
 * filled button, which opens the steps; the empty list says only that it is empty.
 */
export function TracksTable({ tracks, addHref }: { tracks: TrackRow[]; addHref: string }) {
  const [{ q: query, status: narrowed }, set] = useListAddress(toolById("music-tracks").href, [
    "q",
    "status",
  ]);
  const { order, sort } = useOrder(LEADS);
  const words = query.trim().toLowerCase();
  const chosen = NARROWINGS.find((n) => n.id === narrowed);
  const filters = NARROWINGS.map((filter) => ({
    ...filter,
    count: tracks.filter(filter.holds).length,
  })).filter((filter) => filter.count || filter.id === narrowed);
  const found = tracks.filter(
    (t) =>
      (!chosen || chosen.holds(t)) &&
      (!words || t.title.toLowerCase().includes(words) || t.credit.toLowerCase().includes(words)),
  );
  const shown = ranked(found, order, BY);
  return (
    <>
      <TrailAside>
        <EditOnly>
          <ButtonLink variant="primary" href={addHref}>
            <PlusGlyph aria-hidden />
            Add track
          </ButtonLink>
        </EditOnly>
      </TrailAside>
      <Table
        label="Tracks"
        columns={[
          { key: "title", header: "Track", name: true, wrap: true, sort: sort("title") },
          { key: "genre", header: "Genre", wide: true },
          { key: "released", header: "Released", kind: "mono", wide: true, sort: sort("released") },
          {
            key: "length",
            header: "Length",
            kind: "mono",
            alignment: "trailing",
            wide: true,
            sort: sort("length"),
          },
        ]}
        toolbar={
          tracks.length ? (
            <VStack className="w-full" spacing="sm">
              <DashboardSearch
                value={query}
                onChange={(q) => set({ q }, true)}
                placeholder="Find by title or artist"
                aria-label="Find a track by its title or its artist"
              />
              {filters.length ? (
                <ChipGroup label="Track status">
                  {filters.map(({ id, label, count }) => (
                    <Chip
                      key={id}
                      selected={narrowed === id}
                      aria-pressed={narrowed === id}
                      count={count}
                      onClick={() => set({ status: narrowed === id ? "" : id })}
                    >
                      {label}
                    </Chip>
                  ))}
                </ChipGroup>
              ) : null}
            </VStack>
          ) : undefined
        }
        empty={tracks.length ? "No track matches." : "No tracks yet."}
      >
        {shown.map((t) => (
          <TableRow
            key={t.id}
            href={t.href}
            cells={{
              title: (
                <span className="flex min-w-0 flex-col items-start">
                  <HStack as="span" spacing="xs" wrap className="min-w-0 max-w-full">
                    <span className="min-w-0 text-pretty">{t.title}</span>
                    {t.featured ? <Pill size="small">Featured</Pill> : null}
                    {t.needs.length ? (
                      <Pill size="small">{needsLine(t)}</Pill>
                    ) : t.published ? null : (
                      <Pill size="small">Not live</Pill>
                    )}
                  </HStack>
                  <Text as="span" font="caption" className="max-w-full text-pretty">
                    {t.credit}
                  </Text>
                </span>
              ),
              genre: t.genre,
              released: t.released ? dayOf(t.released) : "None",
              length: t.seconds === null ? "None" : clock(t.seconds),
            }}
          />
        ))}
      </Table>
    </>
  );
}
