"use client";

import {
  Button,
  ButtonLink,
  DownloadGlyph,
  GlyphLink,
  List,
  PauseGlyph,
  PlayGlyph,
  TrackRow,
  VStack,
} from "@ws/ui";
import { useState } from "react";
import { CopyText } from "../../../../components/copy-text";
import { useRecording } from "../../../../components/recording";
import { StudioSection } from "../../studio-section";

export interface VerseLine {
  key: string;
  /** What is recited, in the recitation's language. */
  words: string;
  src: string;
  save: string;
  /** Where another site may point to it, or null where the terms ask first. */
  link: string | null;
}

/** How many stand before the rest are asked for. */
const FIRST = 7;

/**
 * A recitation's sura a verse at a time: each heard where it stands, saved, or linked to, from the
 * recitation's own files, so a verse recorded again is the one had here.
 */
export function StudioVerses({
  verses,
  dir,
  lang,
  download,
  size,
}: {
  verses: readonly VerseLine[];
  dir: "ltr" | "rtl";
  lang: string;
  /** Where all of them come from as one, and how large that is. */
  download: string;
  size: string;
}) {
  const [all, setAll] = useState(false);
  const folded = !all && verses.length > FIRST + 1;
  return (
    <StudioSection
      id="studio-verses"
      title="Verses"
      action={
        <ButtonLink as="a" href={download} download>
          <DownloadGlyph aria-hidden />
          Download all, {size}
        </ButtonLink>
      }
    >
      <VStack spacing="md">
        <List as="ul">
          {(folded ? verses.slice(0, FIRST) : verses).map((v) => (
            <li key={v.key}>
              <Line verse={v} dir={dir} lang={lang} />
            </li>
          ))}
        </List>
        {folded ? (
          <Button className="self-start" onClick={() => setAll(true)}>
            Show all {verses.length} verses
          </Button>
        ) : null}
      </VStack>
    </StudioSection>
  );
}

function Line({ verse: v, dir, lang }: { verse: VerseLine; dir: "ltr" | "rtl"; lang: string }) {
  const { on, toggle } = useRecording({ id: v.key, src: v.src });
  return (
    <TrackRow
      artwork={null}
      title={v.key}
      subtitle={
        <span dir={dir} lang={lang}>
          {v.words}
        </span>
      }
      trailing={on ? <PauseGlyph aria-hidden /> : <PlayGlyph aria-hidden />}
      live={on}
      onPlay={toggle}
      actions={
        <>
          {v.link ? <CopyText text={v.link} label={`Copy the link to ${v.key}`} /> : null}
          <GlyphLink as="a" href={v.save} download aria-label={`Download ${v.key}`}>
            <DownloadGlyph />
          </GlyphLink>
        </>
      }
    />
  );
}
