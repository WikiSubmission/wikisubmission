"use client";

import {
  Artwork,
  Fact,
  Facts,
  List,
  Meter,
  Pill,
  Row,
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
 * choosing them: their portrait where they have one, the name where the menu shows a shorter
 * one, the language, and how much of the Quran they have recorded. A recitation is whole unless
 * it is in progress, since one is published only with every verse or as in progress
 * (`save_quran_reciter`); one in progress says how many suras and verses it has, with a bar of
 * the verses and each recorded sura beneath. The apps raise the same (`ReciterSheet`).
 */
export function ReciterSheet({
  reciter,
  backend,
  counts,
  titles,
  onClose,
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
  // One with no portrait shows none: the sheet is then its facts.
  const picture = reciterPicture(backend, shown);
  const whole = { suras: counts.length, verses: counts.reduce((sum, n) => sum + n, 0) };
  // Undefined while it is read, null where it could not be.
  const suras = shown.in_progress ? read.get(shown.id)?.suras : undefined;
  const has = suras ? recordedTotals(suras) : null;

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
        <Facts label={voice}>
          {voice === shown.name ? null : <Fact name={ABOUT_RECITER.name}>{shown.name}</Fact>}
          <Fact name={ABOUT_RECITER.language}>{languageLabel(shown.language)}</Fact>
          {!shown.in_progress ? (
            <>
              <Fact name={ABOUT_RECITER.suras}>{ABOUT_RECITER.all(count(whole.suras))}</Fact>
              <Fact name={ABOUT_RECITER.verses}>{ABOUT_RECITER.all(count(whole.verses))}</Fact>
            </>
          ) : has ? (
            <>
              <Fact name={ABOUT_RECITER.suras}>
                {ABOUT_RECITER.of(count(has.suras), count(whole.suras))}
              </Fact>
              <Fact name={ABOUT_RECITER.verses}>
                {ABOUT_RECITER.of(count(has.verses), count(whole.verses))}
              </Fact>
            </>
          ) : null}
        </Facts>
        {!shown.in_progress ? null : suras && has ? (
          <>
            <Meter
              label={ABOUT_RECITER.verses}
              value={has.verses}
              max={whole.verses}
              surface="page"
              spoken={ABOUT_RECITER.recorded(count(has.verses), count(whole.verses))}
            />
            <List>
              {[...suras].map(([chapter, verses]) => (
                <Row
                  key={chapter}
                  leading={chapter}
                  title={titles[chapter - 1] ?? `Sura ${chapter}`}
                  trailing={UNRECORDED.count(
                    verses.filter((v) => v > 0).length,
                    counts[chapter - 1] ?? 0,
                  )}
                />
              ))}
            </List>
          </>
        ) : suras === null ? (
          <Text color="secondary">{UNRECORDED.failed}</Text>
        ) : (
          <ThinkingStar className="self-center" />
        )}
      </VStack>
    </Sheet>
  );
}
