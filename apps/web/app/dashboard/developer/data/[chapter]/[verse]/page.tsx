import { atLeast } from "@ws/db";
import { Fact, Facts, HStack, Spacer, Table, TableRow, TextLink, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { authClient } from "../../../../../../lib/auth/server";
import {
  NOTE_FIELDS,
  neighbors,
  type QuranField,
  type QuranKey,
  type QuranTable,
  TITLE_FIELDS,
  VERSE_FIELDS,
  verseIdOf,
  verseRecord,
  WORD_FIELDS,
} from "../../../../../../lib/dashboard/quran-data";
import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import { DataText } from "../../../../_frame/data-text";
import { saveQuranText } from "../../../../_frame/quran-actions";
import { SheetTitle } from "../../../../_frame/sheet-frame";
import { Group } from "../../../../_frame/tab-page";
import { verseHref } from "../../reads";

type Params = { params: Promise<{ chapter: string; verse: string }> };

export async function generateMetadata({ params }: Params) {
  const { chapter, verse } = await params;
  return pageMeta({
    kind: "page",
    title: `Verse ${chapter}:${verse}`,
    description:
      "One verse of the Quran as stored: its text, subtitle, footnote and words in every language, and its sura's titles.",
    path: verseHref(Number(chapter), Number(verse)),
    index: false,
  });
}

/** A row's fields as facts, each its words whole with the way to correct them. */
function FieldFacts({
  label,
  table,
  rowKey,
  fields,
  row,
  editable,
}: {
  label: string;
  table: QuranTable;
  rowKey: QuranKey;
  fields: QuranField[];
  row: Record<string, unknown> | null;
  editable: boolean;
}) {
  return (
    <Facts label={label}>
      {fields.map((f) => {
        const was = String(row?.[f.column] ?? "");
        return (
          <Fact key={f.column} name={f.label}>
            <DataText
              label={`${label}, ${f.label}`}
              value={was}
              dir={f.dir}
              lang={f.lang}
              editable={editable}
              save={saveQuranText.bind(null, table, rowKey, f.column, was)}
            />
          </Fact>
        );
      })}
    </Facts>
  );
}

/**
 * One verse in the sheet, everything stored for it: its words (the Arabic, how it sounds and each
 * translation), its subtitle and footnote in every language (a language with none reads None,
 * and writing one adds it), its words one by one, each opening its gloss and root, and its sura's
 * titles. The verse before and after are a step away. Every field is corrected in place, the
 * change logged as every content edit is.
 */
export default async function DataVersePage({ params }: Params) {
  const p = await params;
  const id = verseIdOf(p.chapter, p.verse);
  const { viewer } = await requireTool(
    "data-quran",
    id ? verseHref(Number(p.chapter), Number(p.verse)) : undefined,
  );
  if (!id) notFound();
  const db = await authClient();
  const record = await verseRecord(db, id);
  if (!record) notFound();
  const { verse, subtitle, footnote, words, chapter } = record;
  const { previous, next } = await neighbors(db, verse.verse_index);
  const editable = atLeast(viewer.role, "developer");
  const key = { verse_id: id };
  return (
    <>
      <SheetTitle title={id} caption={`Sura ${chapter.chapter_number}, ${chapter.title_english}`} />
      <VStack spacing="lg">
        <HStack>
          {previous ? (
            <TextLink
              font="label-sm"
              href={verseHref(previous.chapter_number, previous.verse_number)}
            >
              {previous.verse_id}
            </TextLink>
          ) : null}
          <Spacer />
          {next ? (
            <TextLink font="label-sm" href={verseHref(next.chapter_number, next.verse_number)}>
              {next.verse_id}
            </TextLink>
          ) : null}
        </HStack>
        <Group id="text" title="Text">
          <FieldFacts
            label="Text"
            table="quran_verses"
            rowKey={key}
            fields={VERSE_FIELDS}
            row={verse}
            editable={editable}
          />
        </Group>
        <Group id="subtitle" title="Subtitle">
          <FieldFacts
            label="Subtitle"
            table="quran_subtitles"
            rowKey={key}
            fields={NOTE_FIELDS}
            row={subtitle}
            editable={editable}
          />
        </Group>
        <Group id="footnote" title="Footnote">
          <FieldFacts
            label="Footnote"
            table="quran_footnotes"
            rowKey={key}
            fields={NOTE_FIELDS}
            row={footnote}
            editable={editable}
          />
        </Group>
        <Group id="words" title="Words">
          <Table
            label="Words"
            expandable
            columns={[
              { key: "n", header: "Word", kind: "mono" },
              { key: "arabic", header: "Arabic" },
              { key: "english", header: "English", size: "flex" },
              { key: "root", header: "Root", wide: true },
            ]}
            empty="This verse has no words stored."
          >
            {words.map((w) => (
              <TableRow
                key={w.word_index}
                cells={{
                  n: w.word_index,
                  arabic: (
                    <span dir="rtl" lang="ar">
                      {w.arabic}
                    </span>
                  ),
                  english: <span className="block truncate">{w.english}</span>,
                  root: (
                    <span dir="rtl" lang="ar">
                      {w.root_word}
                    </span>
                  ),
                }}
                detail={
                  <FieldFacts
                    label={`Word ${w.word_index}`}
                    table="quran_words"
                    rowKey={{ verse_id: id, word_index: w.word_index }}
                    fields={WORD_FIELDS}
                    row={w}
                    editable={editable}
                  />
                }
              />
            ))}
          </Table>
        </Group>
        <Group
          id="titles"
          title={`Sura ${chapter.chapter_number}`}
          note="Its titles, shared by every verse of the sura."
        >
          <FieldFacts
            label="Title"
            table="quran_chapters"
            rowKey={{ chapter_number: chapter.chapter_number }}
            fields={TITLE_FIELDS}
            row={chapter}
            editable={editable}
          />
        </Group>
      </VStack>
    </>
  );
}
