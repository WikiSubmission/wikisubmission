"use client";

import {
  ButtonLink,
  Chip,
  ChipGroup,
  clock,
  HStack,
  Pill,
  PlusGlyph,
  SearchField,
  Table,
  TableRow,
  Text,
  VStack,
} from "@ws/ui";
import { useState } from "react";
import { dayOf } from "../../../../lib/format";
import { EditOnly } from "../../_frame/edit-access";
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
  { id: "blocked", label: "Cannot go live yet", holds: (t: TrackRow) => t.needs.length > 0 },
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

/** What a track still needs, said once for its pill and its hover. */
const needsLine = (t: TrackRow) => `Needs ${t.needs.join(", ").toLowerCase()}`;

/**
 * Every track, the latest added first until a heading ranks them, found and narrowed in place: a
 * field finds a title or an artist, and chips narrow the list to the tracks not live and the ones
 * that cannot be yet, each chip with how many there are and gone when there are none, so a list
 * with nothing waiting shows every track and no chips. Track, Released and Length rank the list
 * (a second press reverses it, a third gives back the added order), the field and the chip staying
 * as they are. A row is the track with who it is by, its genre, when it came out and its length;
 * beside its title stand Featured, Not live and what it still needs (all of it on hover), quiet
 * where the work is routine, and a live track carries no other mark. The way to add one is the
 * page's own action, at the head beside its name, as every list's is: + Track, the one filled
 * button, which opens the steps.
 */
export function TracksTable({ tracks, addHref }: { tracks: TrackRow[]; addHref: string }) {
  const [query, setQuery] = useState("");
  const [narrowed, setNarrowed] = useState<string | null>(null);
  const { order, sort } = useOrder(LEADS);
  const words = query.trim().toLowerCase();
  const chosen = NARROWINGS.find((n) => n.id === narrowed);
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
            Track
          </ButtonLink>
        </EditOnly>
      </TrailAside>
      <Table
        label="Tracks"
        columns={[
          { key: "title", header: "Track", name: true, sort: sort("title") },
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
              <VStack width="sheet" className="w-full">
                <SearchField
                  value={query}
                  onChange={setQuery}
                  placeholder="Title or artist"
                  aria-label="Find a track by its title or its artist"
                />
              </VStack>
              <ChipGroup label="State" visibleLabel>
                {NARROWINGS.map((n) => {
                  const held = tracks.filter(n.holds).length;
                  return held || narrowed === n.id ? (
                    <Chip
                      key={n.id}
                      selected={narrowed === n.id}
                      aria-pressed={narrowed === n.id}
                      count={held}
                      onClick={() => setNarrowed(narrowed === n.id ? null : n.id)}
                    >
                      {n.label}
                    </Chip>
                  ) : null;
                })}
              </ChipGroup>
            </VStack>
          ) : undefined
        }
        empty={tracks.length ? "No track matches." : "No tracks yet."}
        emptyAction={
          tracks.length ? undefined : (
            <EditOnly>
              <ButtonLink href={addHref}>Add a track</ButtonLink>
            </EditOnly>
          )
        }
      >
        {shown.map((t) => (
          <TableRow
            key={t.id}
            href={t.href}
            cells={{
              title: (
                <span className="flex min-w-0 flex-col items-start">
                  <HStack spacing="xs" className="min-w-0 max-w-full flex-wrap">
                    <span className="min-w-0 truncate">{t.title}</span>
                    {t.featured ? (
                      <Pill size="small" tone="wash" className="shrink-0">
                        <Text as="span" font="badge" color="accent">
                          Featured
                        </Text>
                      </Pill>
                    ) : null}
                    {t.published ? null : (
                      <Pill size="small" className="shrink-0">
                        <Text as="span" font="badge" color="secondary">
                          Not live
                        </Text>
                      </Pill>
                    )}
                    {t.needs.length ? (
                      <Pill size="small" fullText={needsLine(t)}>
                        <Text as="span" font="badge" color="secondary" className="truncate">
                          {needsLine(t)}
                        </Text>
                      </Pill>
                    ) : null}
                  </HStack>
                  <Text as="span" font="caption" className="max-w-full truncate">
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
