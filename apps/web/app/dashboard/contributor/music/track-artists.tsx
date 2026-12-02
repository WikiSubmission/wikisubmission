"use client";

import { ChevronGlyph, CloseGlyph, GlyphButton, HStack, Table, TableRow, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Failure } from "../../../../components/failure";
import { tried } from "../../../../lib/dashboard/refusals";
import { AddOrLink } from "../../_frame/add-or-link";
import { EditOnly } from "../../_frame/edit-access";
import { changeCredit, creditArtist, creditNewArtist } from "./actions";
import { artistSheet } from "./links";

/**
 * Who a track is by, in its order, the first leading: each artist the way to their sheet, with a
 * step earlier and a remove at the row's end (the last one stays, since a track is by someone);
 * then Add an artist, one already here or a new name.
 */
export function TrackArtists({
  track,
  artists,
  choices,
}: {
  track: string;
  artists: ReadonlyArray<{ id: string; name: string }>;
  /** The artists not yet credited on it. */
  choices: ReadonlyArray<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const [why, setWhy] = useState("");
  const [pending, start] = useTransition();
  const act = (artist: string, change: "remove" | "earlier") =>
    start(async () => {
      const failed = await tried(changeCredit(track, artist, change));
      setWhy(failed ?? "");
      if (!failed) router.refresh();
    });
  // Add an artist close under the list it adds to, rather than a section's step away.
  return (
    <VStack spacing="sm" alignment="leading">
      <Table
        label="Artists"
        head={false}
        columns={[
          { key: "name", header: "Artist", name: true },
          { key: "actions", header: "", kind: "control", size: "fit" },
        ]}
      >
        {artists.map((a, i) => (
          <TableRow
            key={a.id}
            href={artistSheet(a.id)}
            cells={{
              name: a.name,
              actions: (
                <EditOnly>
                  <HStack spacing="xs">
                    {i > 0 ? (
                      <GlyphButton
                        aria-label={`Credit ${a.name} earlier`}
                        disabled={pending}
                        onClick={() => act(a.id, "earlier")}
                      >
                        <ChevronGlyph className="-rotate-90" />
                      </GlyphButton>
                    ) : null}
                    {artists.length > 1 ? (
                      <GlyphButton
                        aria-label={`Take ${a.name} off this track`}
                        disabled={pending}
                        onClick={() => act(a.id, "remove")}
                      >
                        <CloseGlyph />
                      </GlyphButton>
                    ) : null}
                  </HStack>
                </EditOnly>
              ),
            }}
          />
        ))}
      </Table>
      {why ? <Failure why={why} /> : null}
      <AddOrLink
        label="Add an artist"
        field="Artist"
        placeholder="A name"
        choices={choices.map((c) => ({ value: c.id, label: c.name }))}
        add={(_value, shown) => creditNewArtist(track, shown)}
        link={(value) => creditArtist(track, value)}
      />
    </VStack>
  );
}
