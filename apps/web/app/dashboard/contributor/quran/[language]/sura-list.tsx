"use client";

import { Chip, ChipGroup, HStack, Table, TableRow, Text, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Failure } from "../../../../../components/failure";
import { count } from "../../../../../lib/format";
import { DashboardSearch } from "../../../_frame/dashboard-search";
import { ranked, useOrder } from "../../../_frame/use-order";

/** A sura as the language's list takes it. */
export interface SuraLine {
  number: number;
  /** Its title in the language, empty where it has none yet. */
  title: string;
  english: string;
  /** Its verses, and how many of them the language has. */
  verses: number;
  held: number;
  /** Where its row goes: its first verse still to write, else its first verse. */
  href: string;
}

/** Accents and case set aside, so a title is found however it is typed. */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/*
 * Verses ranks by the share of a sura's verses that are written, the furthest along first, since
 * the suras differ in length.
 */
const LEADS = { progress: "descending" } as const;
const BY = { progress: (s: SuraLine) => (s.verses ? s.held / s.verses : 0) };

/**
 * A language's suras, for going anywhere in it: each with how many of its verses are written, and
 * a title in the language marked where it is still English's. Verses ranks them by progress (a
 * second press reverses it, a third gives back the book's order). A field goes straight to a verse
 * by its key ("2:255") on Enter and otherwise finds suras by number or title, and one chip beneath
 * it narrows the list to the suras not finished, with how many there are. A row opens the sura where its writing picks up. The recitation's files by
 * sura read the same way.
 */
export function SuraList({
  suras,
  direction,
  lang,
  verseHref,
}: {
  suras: SuraLine[];
  direction: "ltr" | "rtl";
  lang: string;
  /** A verse's page, from the address of 1:1 with its key swapped in. */
  verseHref: string;
}) {
  const router = useRouter();
  const { order, sort } = useOrder(LEADS);
  const [unfinished, setUnfinished] = useState(false);
  const [key, setKey] = useState("");
  const [why, setWhy] = useState<string | null>(null);
  const open = suras.filter((s) => s.held < s.verses);
  const only = unfinished && open.length > 0;
  const words = plain(key);
  // A verse's key finds its sura as it is typed; Enter goes to the verse itself.
  const numbered = /^(\d{1,3})(?:[:.\s]\s*\d*)?$/.exec(words)?.[1];
  const sought = (only ? open : suras).filter((s) =>
    numbered
      ? String(s.number).startsWith(numbered)
      : plain(`${s.title} ${s.english}`).includes(words),
  );
  const shown = ranked(sought, order, BY);
  const go = () => {
    const match = /^\s*(\d{1,3})\s*[:.\s]\s*(\d{1,3})\s*$/.exec(key);
    const sura = match ? suras.find((s) => s.number === Number(match[1])) : undefined;
    const verse = match ? Number(match[2]) : 0;
    const [first] = shown;
    if (!match && first) return router.push(first.href);
    if (!sura || verse > sura.verses) return setWhy("No such verse. Write it as 2:255.");
    setWhy(null);
    router.push(verseHref.replace(/\/1\/1$/, `/${sura.number}/${verse}`));
  };
  return (
    <Table
      label="Suras"
      empty="No sura by that name."
      columns={[
        { key: "n", header: "Sura", kind: "mono" },
        { key: "title", header: "Title" },
        {
          key: "verses",
          header: "Verses",
          kind: "mono",
          alignment: "trailing",
          sort: sort("progress"),
        },
      ]}
      toolbar={
        <VStack className="w-full" spacing="sm" alignment="leading">
          <DashboardSearch
            aria-label="Find a sura, or go to a verse by its key"
            placeholder="Sura, or a verse such as 2:255"
            value={key}
            onChange={(next) => {
              setKey(next);
              setWhy(null);
            }}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || !key.trim()) return;
              e.preventDefault();
              go();
            }}
          />
          {open.length ? (
            <ChipGroup label="Narrow the suras">
              <Chip
                selected={only}
                aria-pressed={only}
                count={open.length}
                onClick={() => setUnfinished(!only)}
              >
                Unfinished
              </Chip>
            </ChipGroup>
          ) : null}
          <Failure why={why} />
        </VStack>
      }
    >
      {shown.map((s) => (
        <TableRow
          key={s.number}
          href={s.href}
          cells={{
            n: s.number,
            title: s.title ? (
              <span dir={direction} lang={lang}>
                {s.title}
              </span>
            ) : (
              <HStack as="span" spacing="xs" alignment="baseline" wrap>
                <span>{s.english}</span>
                <Text as="span" font="caption" color="tertiary">
                  No title yet
                </Text>
              </HStack>
            ),
            verses: s.held >= s.verses ? count(s.verses) : `${count(s.held)} of ${count(s.verses)}`,
          }}
        />
      ))}
    </Table>
  );
}
