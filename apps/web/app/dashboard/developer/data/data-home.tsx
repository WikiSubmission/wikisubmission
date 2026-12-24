"use client";

import { Pill, Table, TableRow } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { count, plural } from "../../../../lib/format";
import { DashboardSearch } from "../../_frame/dashboard-search";
import { Flow, FlowBody } from "../../_frame/flow";
import { type ChapterChoice, chapterHref, dataHref, type VerseLine, verseHref } from "./reads";

/** Accents and case set aside, so a title is found however it is typed. */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** Verses as rows, each its key, its English and whether it has a subtitle or a footnote. */
export function VerseRows({
  label,
  lines,
  footer,
  empty,
}: {
  label: string;
  lines: VerseLine[];
  footer?: string;
  empty: string;
}) {
  return (
    <Table
      label={label}
      columns={[
        { key: "key", header: "Verse", kind: "mono" },
        { key: "english", header: "English", wrap: true },
        { key: "holds", header: "", kind: "control", alignment: "trailing", wide: true },
      ]}
      footer={footer}
      empty={empty}
    >
      {lines.map((l) => (
        <TableRow
          key={l.id}
          href={verseHref(Number(l.id.split(":")[0]), l.verse)}
          cells={{
            key: l.id,
            english: l.english,
            holds: (
              <span className="inline-flex gap-xs">
                {l.subtitle ? <Pill size="small">Subtitle</Pill> : null}
                {l.footnote ? <Pill size="small">Footnote</Pill> : null}
              </span>
            ),
          }}
        />
      ))}
    </Table>
  );
}

/**
 * The Quran's stored data, from the book down: one field that finds a sura as it is typed, goes to a
 * verse by its key ("2:255") on Enter, and otherwise finds verses by their English words; beneath it
 * the suras, or the verses found.
 */
export function DataHome({
  chapters,
  found,
  query,
}: {
  chapters: ChapterChoice[];
  /** The verses whose English holds `query`, once it was asked for. */
  found: VerseLine[] | null;
  query: string;
}) {
  const router = useRouter();
  const [typed, setTyped] = useState(query);
  const words = plain(typed);
  const numbered = /^(\d{1,3})(?:[:.\s]\s*\d*)?$/.exec(words)?.[1];
  const suras = chapters.filter((c) =>
    numbered ? String(c.number).startsWith(numbered) : plain(c.title).includes(words),
  );
  const go = () => {
    // A key goes to its verse, the unnumbered opening (2:0) among them.
    const key = /^(\d{1,3})\s*[:.\s]\s*(\d{1,3})$/.exec(words);
    const [first] = suras;
    if (key) router.push(verseHref(Number(key[1]), Number(key[2])));
    else if (numbered && first) router.push(chapterHref(first.number));
    else router.push(words ? `${dataHref()}?q=${encodeURIComponent(typed.trim())}` : dataHref());
  };
  const showing = found && typed.trim() === query;
  return (
    <Flow>
      <FlowBody
        name={
          <DashboardSearch
            value={typed}
            onChange={setTyped}
            placeholder="Sura, 2:255, or words"
            aria-label="Find a sura, go to a verse by its key, or press Return to find verses by their English words"
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              go();
            }}
          />
        }
      >
        {showing ? (
          <VerseRows
            label="Verses found"
            lines={found}
            footer={
              found.length === 50 ? "The first 50 verses" : plural(found.length, "verse", "verses")
            }
            empty={`No verse's English has "${query}".`}
          />
        ) : (
          <Table
            label="Suras"
            columns={[
              { key: "n", header: "Sura", kind: "mono" },
              { key: "title", header: "Title" },
              { key: "verses", header: "Verses", kind: "mono", alignment: "trailing" },
            ]}
            empty="No sura by that name. Press Return to look in the verses."
          >
            {suras.map((c) => (
              <TableRow
                key={c.number}
                href={chapterHref(c.number)}
                cells={{ n: c.number, title: c.title, verses: count(c.verses) }}
              />
            ))}
          </Table>
        )}
      </FlowBody>
    </Flow>
  );
}
