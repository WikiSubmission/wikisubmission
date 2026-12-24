"use client";

import { ArabicInline, ButtonLink, ChevronGlyph, Table, TableRow, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import {
  Flow,
  FlowBody,
  FlowIntro,
  FlowName,
  FlowPart,
  FlowRow,
  FlowRows,
} from "../../../../_frame/flow";
import { Letters } from "../../../../contributor/quran/letters";
import { StoredLines, StoredProse, type StoredText } from "../../lines";

type Step = { id: string; href: string } | null;

/**
 * One verse as stored, read as the book sets it and corrected where it stands: the Arabic, then the
 * verse in one language with its subtitle and footnote, and its words. The language is a word of the
 * sentence, and every language stands at the foot to be compared and gone into. It is kept in the
 * address, so the verse after opens in the same one.
 */
export function StoredVerse({
  id,
  sura,
  language,
  languages,
  arabic,
  verse,
  subtitle,
  footnote,
  words,
  previous,
  next,
}: {
  id: string;
  sura: { title: string; href: string };
  language: string;
  /** Every language, with its words for this verse. */
  languages: { id: string; label: string; lang: string; words: string; href: string }[];
  /** The Arabic, then the ways it is also kept: plain, and as it sounds. */
  arabic: [StoredText, ...StoredText[]];
  verse: StoredText;
  subtitle: StoredText;
  footnote: StoredText;
  words: { n: number; arabic: string; english: string; root: string; texts: StoredText[] }[];
  previous: Step;
  next: Step;
}) {
  const router = useRouter();
  const above = useMemo(() => [{ label: sura.title, href: sura.href }], [sura.title, sura.href]);
  const [written, ...forms] = arabic;
  const label = languages.find((l) => l.id === language)?.label ?? "";
  return (
    <Flow>
      <FlowBody>
        <FlowIntro
          name={<FlowName label="Verse" value={id} above={above} />}
          parts={[
            "Stored in Arabic and shown in ",
            {
              key: "language",
              text: label,
              value: language,
              choices: languages.map((l) => ({ value: l.id, label: l.label })),
              save: async (to) => {
                const chosen = languages.find((l) => l.id === to);
                if (chosen) router.replace(chosen.href, { scroll: false });
                return null;
              },
            },
            ".",
          ]}
          acts={
            <>
              {previous ? (
                <ButtonLink href={previous.href} aria-label={`Back to ${previous.id}`}>
                  <ChevronGlyph direction="back" aria-hidden />
                  {previous.id}
                </ButtonLink>
              ) : null}
              {next ? (
                <ButtonLink href={next.href} aria-label={`On to ${next.id}`}>
                  {next.id}
                  <ChevronGlyph aria-hidden />
                </ButtonLink>
              ) : null}
            </>
          }
        />
        <FlowPart title="Arabic">
          <StoredProse text={written} font="arabic" />
          <StoredLines texts={forms} />
        </FlowPart>
        <FlowPart title={label}>
          <VStack key={language} spacing="md" className="enter">
            <StoredProse text={subtitle} adds="Add a subtitle" />
            <StoredProse text={verse} font="reading" adds="Write the verse" />
            <StoredProse text={footnote} adds="Add a footnote" />
          </VStack>
        </FlowPart>
        <FlowPart title="Words">
          <Table
            label="Words"
            expandable
            columns={[
              { key: "n", header: "Word", kind: "mono" },
              { key: "arabic", header: "Arabic", kind: "primary", size: "fit" },
              { key: "english", header: "English", name: true },
              { key: "root", header: "Root", size: "fit", wide: true },
            ]}
            empty="This verse has no words stored."
          >
            {words.map((w) => (
              <TableRow
                key={w.n}
                cells={{
                  n: w.n,
                  arabic: <ArabicInline>{w.arabic}</ArabicInline>,
                  english: <span className="block break-words">{w.english}</span>,
                  root: <ArabicInline>{w.root}</ArabicInline>,
                }}
                detail={<StoredLines texts={w.texts} />}
              />
            ))}
          </Table>
        </FlowPart>
        <FlowPart title="Every language">
          <FlowRows>
            {languages.map((l) => (
              <FlowRow
                key={l.id}
                href={l.href}
                picture={<Letters>{l.lang.toUpperCase()}</Letters>}
                title={l.label}
                note={l.words || "Not written yet"}
                noteLang={l.words ? l.lang : undefined}
              />
            ))}
          </FlowRows>
        </FlowPart>
      </FlowBody>
    </Flow>
  );
}
