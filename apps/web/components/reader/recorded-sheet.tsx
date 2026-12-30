"use client";

import { Button, Meter, Option, OptionList, PlayGlyph, Sheet, Text, VStack } from "@ws/ui";
import { useEffect, useState } from "react";
import { UNRECORDED } from "../../content/quran";
import { browserAuth } from "../../lib/auth/client";
import { type Reciter, shortName } from "../../lib/quran/recitations";

type Suras = ReadonlyMap<number, readonly number[]>;

/**
 * The suras a recitation still being recorded has any verse of, each a press that plays from it:
 * its number and name, and under the name of one not yet whole a bar of the verses it has, as the
 * dashboard draws a sura part way in. A whole sura says nothing more, so the list reads as what
 * there is to hear. The recorded verses' sheet and a reciter's own (`ReciterSheet`) list them the
 * same.
 */
export function RecordedSuras({
  suras,
  counts,
  titles,
  onPlay,
}: {
  suras: Suras;
  /** Each sura's count of numbered verses, by its number less one. */
  counts: readonly number[];
  /** Each sura's name, by its number less one. */
  titles: readonly string[];
  onPlay: (chapter: number) => void;
}) {
  return (
    <OptionList>
      {[...suras].map(([chapter, verses]) => {
        const title = titles[chapter - 1] ?? `Sura ${chapter}`;
        const has = verses.filter((v) => v > 0).length;
        const whole = counts[chapter - 1] ?? 0;
        return (
          <Option
            key={chapter}
            leading={chapter}
            title={title}
            subtitle={
              has < whole ? (
                <span className="block pt-xs">
                  <Meter
                    label={title}
                    value={has}
                    max={whole}
                    surface="page"
                    spoken={UNRECORDED.count(has, whole)}
                  />
                </span>
              ) : undefined
            }
            onClick={() => onPlay(chapter)}
          />
        );
      })}
    </OptionList>
  );
}

/**
 * Every sura a recitation still being recorded has any verse of, the sheet Browse all raises from
 * the note that a verse is not recorded yet: Play all, then each sura (`RecordedSuras`). A press
 * plays the recorded verses from that sura on, through every recorded sura after it, so the
 * reader hears what there is without walking into each gap. Read as it opens, so a verse added
 * since is there. The reader opens where it starts, at that verse, so the page follows the
 * recitation from there. The app offers the same (`RecordedSheet.swift`).
 */
export function RecordedSheet({
  open,
  onClose,
  reciter,
  counts,
  titles,
  onPlay,
}: {
  open: boolean;
  onClose: () => void;
  reciter: Reciter;
  /** Each sura's count of numbered verses, by its number less one. */
  counts: readonly number[];
  /** Each sura's name, by its number less one. */
  titles: readonly string[];
  /** Plays from a sura, the first recorded where none is named. */
  onPlay: (suras: Suras, chapter?: number) => void;
}) {
  const [suras, setSuras] = useState<Suras | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setSuras(null);
    setFailed(false);
    void browserAuth()
      .rpc("quran_recorded", { p_reciter: reciter.id })
      .then(({ data, error }) => {
        if (!live) return;
        if (error) return setFailed(true);
        setSuras(new Map(data.map((s) => [s.chapter_number, s.verses])));
      });
    return () => {
      live = false;
    };
  }, [open, reciter.id]);

  return (
    <Sheet open={open} onClose={onClose} title={shortName(reciter)}>
      {failed ? (
        <Text font="body" color="secondary">
          {UNRECORDED.failed}
        </Text>
      ) : suras ? (
        <VStack spacing="md">
          <Button variant="primary" disabled={!suras.size} onClick={() => onPlay(suras)}>
            <PlayGlyph aria-hidden />
            {UNRECORDED.playAll}
          </Button>
          <RecordedSuras
            suras={suras}
            counts={counts}
            titles={titles}
            onPlay={(chapter) => onPlay(suras, chapter)}
          />
        </VStack>
      ) : null}
    </Sheet>
  );
}
