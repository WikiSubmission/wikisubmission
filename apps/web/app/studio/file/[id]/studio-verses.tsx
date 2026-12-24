"use client";

import { DownloadGlyph, GlyphLink, PauseGlyph, PlayGlyph, Table, TableRow, Text } from "@ws/ui";
import { CopyText } from "../../../../components/copy-text";
import type { Playable } from "../../../../lib/music";
import { StudioSection } from "../../studio-section";
import { useHeard } from "./studio-listen";

export interface VerseLine {
  key: string;
  /** What is recited, in the recitation's language. */
  words: string;
  /** As the site's player holds it. */
  sound: Playable;
  save: string;
  /** Where another site may point to it, or null where the terms ask first. */
  link: string | null;
}

/**
 * A recitation's sura a verse at a time, all of it: a press on one hears it in the site's player,
 * which goes on to the verses after it, and each is saved or linked to. They are the recitation's
 * own files, so a verse recorded again is the one had here.
 */
export function StudioVerses({
  verses,
  dir,
  lang,
}: {
  verses: readonly VerseLine[];
  dir: "ltr" | "rtl";
  lang: string;
}) {
  const sounds = verses.map((v) => v.sound);
  return (
    <StudioSection id="studio-verses" title="Verses">
      <Table
        label="Verses"
        head={false}
        columns={[
          { key: "verse", header: "Verse", kind: "mono" },
          { key: "words", header: "Words", name: true, wrap: true },
          { key: "acts", header: "", kind: "control", alignment: "trailing" },
        ]}
      >
        {verses.map((v) => (
          <Line key={v.key} verse={v} sounds={sounds} dir={dir} lang={lang} />
        ))}
      </Table>
    </StudioSection>
  );
}

function Line({
  verse: v,
  sounds,
  dir,
  lang,
}: {
  verse: VerseLine;
  sounds: readonly Playable[];
  dir: "ltr" | "rtl";
  lang: string;
}) {
  const { live, on, press } = useHeard(v.sound, sounds);
  return (
    <TableRow
      selected={live}
      onSelect={press}
      cells={{
        verse: v.key,
        words: (
          <Text as="span" font="subhead" color={live ? "accent" : "primary"} dir={dir} lang={lang}>
            {v.words || v.key}
          </Text>
        ),
        acts: (
          <>
            <span aria-hidden className="flex size-hit-xs items-center justify-center">
              {on ? <PauseGlyph color="accent" /> : <PlayGlyph color="tertiary" />}
            </span>
            {/* A link to one verse is for whoever builds with it, and a phone's words need the room. */}
            {v.link ? (
              <span className="max-md:hidden">
                <CopyText text={v.link} label={`Copy the link to ${v.key}`} variant="plain" />
              </span>
            ) : null}
            <GlyphLink
              as="a"
              href={v.save}
              download
              className="size-hit-xs"
              aria-label={`Download ${v.key}`}
            >
              <DownloadGlyph color="tertiary" />
            </GlyphLink>
          </>
        ),
      }}
    />
  );
}
