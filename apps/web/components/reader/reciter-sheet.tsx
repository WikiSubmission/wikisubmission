"use client";

import {
  Artwork,
  Button,
  Fact,
  Facts,
  Meter,
  Pill,
  PlayGlyph,
  Sheet,
  Text,
  ThinkingStar,
  VStack,
} from "@ws/ui";
import { useEffect, useState } from "react";
import { ABOUT_RECITER, UNRECORDED } from "../../content/quran";
import { browserAuth } from "../../lib/auth/client";
import { count } from "../../lib/format";
import {
  languageLabel,
  type Reciter,
  reciterPicture,
  recordedTotals,
  shortName,
} from "../../lib/quran/recitations";
import { RecordedSuras } from "./recorded-sheet";

type Suras = ReadonlyMap<number, readonly number[]>;

/** How long what a recitation has recorded is kept, so a verse added since is soon there. */
const KEPT_MS = 60_000;

/** What each recitation in progress has recorded, as last read; `suras` null where the read failed. */
const read = new Map<string, { at: number; asked: Promise<void>; suras?: Suras | null }>();

/**
 * Reads the verses a recitation in progress has (`quran_recorded`), at most once a minute a
 * reciter. The reciter menu asks as it opens, so a reciter's sheet opens whole.
 */
export function readRecorded(reciter: string): Promise<void> {
  const held = read.get(reciter);
  if (held && Date.now() - held.at < KEPT_MS) return held.asked;
  const entry: { at: number; asked: Promise<void>; suras?: Suras | null } = {
    at: Date.now(),
    asked: Promise.resolve(),
  };
  entry.asked = Promise.resolve(browserAuth().rpc("quran_recorded", { p_reciter: reciter }))
    .then(({ data, error }) => {
      entry.suras = error ? null : new Map(data.map((s) => [s.chapter_number, s.verses]));
    })
    .catch(() => {
      entry.suras = null;
    })
    .then(() => {
      // A failure is asked again the next time.
      if (entry.suras === null) entry.at = 0;
    });
  read.set(reciter, entry);
  return entry.asked;
}

/**
 * A reciter's own sheet, raised by the info glyph beside their name in the reciter menu without
 * choosing them: their portrait where they have one, Play, which takes the voice and recites in
 * it, the name where the menu shows a shorter one, the language, and how much of the Quran they
 * have recorded as one bar. A recitation is whole unless it is in progress, since one is
 * published only with every verse or as in progress (`save_quran_reciter`): a whole one's bar is
 * full, and one in progress shows the share of the verses it has and, beneath, each recorded
 * sura to play from (`RecordedSuras`). No count of suras or verses is written out. The apps
 * raise the same (`ReciterSheet`).
 */
export function ReciterSheet({
  reciter,
  backend,
  counts,
  titles,
  onClose,
  onPlay,
}: {
  /** Whose sheet is up; null lowers it. */
  reciter: Reciter | null;
  /** Where the pictures are served from. */
  backend: string;
  /** Each sura's count of numbered verses, by its number less one. */
  counts: readonly number[];
  /** Each sura's name, by its number less one. */
  titles: readonly string[];
  onClose: () => void;
  /**
   * Takes the voice and recites in it: for one in progress the verses it has (`suras`), from a
   * sura on or the first recorded where none is named; for a whole one, null.
   */
  onPlay: (reciter: Reciter, suras: Suras | null, chapter?: number) => void;
}) {
  // The last one shown stays while the sheet lowers.
  const [shown, setShown] = useState(reciter);
  if (reciter && reciter !== shown) setShown(reciter);
  const [, arrived] = useState(0);
  const partial = reciter?.in_progress ? reciter.id : null;
  useEffect(() => {
    if (!partial) return;
    let live = true;
    void readRecorded(partial).then(() => {
      if (live) arrived((n) => n + 1);
    });
    return () => {
      live = false;
    };
  }, [partial]);

  if (!shown) return null;
  const voice = shortName(shown);
  // One with no portrait shows none: the sheet is then its words and its bar.
  const picture = reciterPicture(backend, shown);
  const every = counts.reduce((sum, n) => sum + n, 0);
  // Undefined while it is read, null where it could not be.
  const suras = shown.in_progress ? read.get(shown.id)?.suras : undefined;
  const has = shown.in_progress ? (suras ? recordedTotals(suras).verses : null) : every;
  // Never a whole hundred while a verse is missing, never nothing once one is in.
  const share = has ? Math.min(99, Math.max(1, Math.floor((has / Math.max(1, every)) * 100))) : 0;

  return (
    <Sheet open={reciter !== null} onClose={onClose} title={voice}>
      <VStack spacing="md">
        {picture || shown.in_progress ? (
          <VStack spacing="sm" alignment="center">
            {picture ? (
              <span className="w-figure-section">
                <Artwork src={picture} seed={shown.id} size="fill" />
              </span>
            ) : null}
            {shown.in_progress ? <Pill tone="outline">{ABOUT_RECITER.inProgress}</Pill> : null}
          </VStack>
        ) : null}
        <Button
          variant="primary"
          disabled={shown.in_progress && !suras?.size}
          onClick={() => onPlay(shown, shown.in_progress ? (suras ?? null) : null)}
        >
          <PlayGlyph aria-hidden />
          {ABOUT_RECITER.play}
        </Button>
        <Facts label={voice}>
          {voice === shown.name ? null : <Fact name={ABOUT_RECITER.name}>{shown.name}</Fact>}
          <Fact name={ABOUT_RECITER.language}>{languageLabel(shown.language)}</Fact>
        </Facts>
        {has === null ? null : (
          <VStack spacing="xs">
            <Text font="label">{ABOUT_RECITER.recorded}</Text>
            <Meter
              label={ABOUT_RECITER.recorded}
              value={has}
              max={every}
              surface="page"
              spoken={ABOUT_RECITER.spoken(count(has), count(every))}
            />
            <Text font="caption">
              {shown.in_progress ? ABOUT_RECITER.share(share) : ABOUT_RECITER.complete}
            </Text>
          </VStack>
        )}
        {!shown.in_progress ? null : suras ? (
          <RecordedSuras
            suras={suras}
            counts={counts}
            titles={titles}
            onPlay={(chapter) => onPlay(shown, suras, chapter)}
          />
        ) : suras === null ? (
          <Text color="secondary">{UNRECORDED.failed}</Text>
        ) : (
          <ThinkingStar className="self-center" />
        )}
      </VStack>
    </Sheet>
  );
}
