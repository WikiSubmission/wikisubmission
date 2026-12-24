import { CHAPTER_COUNT, parseChapter } from "@ws/quran";
import { ButtonLink } from "@ws/ui";
import { notFound } from "next/navigation";
import { authClient } from "../../../../../lib/auth/server";
import { TITLE_FIELDS } from "../../../../../lib/dashboard/quran-data";
import { plural } from "../../../../../lib/format";
import { requireTool, toolMeta } from "../../../_frame/access";
import { Flow, FlowBody, FlowIntro, FlowName, FlowPart } from "../../../_frame/flow";
import { VerseRows } from "../data-home";
import { StoredLines } from "../lines";
import { chapterHref, chapterLines } from "../reads";

export const metadata = toolMeta("data-quran");

/** One sura as stored: its verses, then its title in each language. */
export default async function DataChapterPage({
  params,
}: {
  params: Promise<{ chapter: string }>;
}) {
  const raw = (await params).chapter;
  const chapter = parseChapter(raw);
  await requireTool("data-quran", chapter ? chapterHref(chapter) : undefined);
  if (!chapter || String(chapter) !== raw) notFound();
  const db = await authClient();
  const [lines, sura] = await Promise.all([
    chapterLines(db, chapter),
    db.from("quran_chapters").select("*").eq("chapter_number", chapter).single(),
  ]);
  if (sura.error) throw sura.error;
  const row = sura.data as Record<string, unknown>;
  return (
    <Flow>
      <FlowBody>
        <FlowIntro
          name={<FlowName label="Sura" value={`${chapter}. ${sura.data.title_english}`} />}
          parts={[`${plural(lines.length, "verse", "verses")} stored.`]}
          acts={
            <>
              {chapter > 1 ? (
                <ButtonLink href={chapterHref(chapter - 1)}>Previous</ButtonLink>
              ) : null}
              {chapter < CHAPTER_COUNT ? (
                <ButtonLink href={chapterHref(chapter + 1)}>Next</ButtonLink>
              ) : null}
            </>
          }
        />
        <FlowPart title="Verses">
          <VerseRows label="Verses" lines={lines} empty="This sura has no verses stored." />
        </FlowPart>
        <FlowPart title="Titles">
          <StoredLines
            texts={TITLE_FIELDS.map((f) => ({
              table: "quran_chapters",
              rowKey: { chapter_number: chapter },
              column: f.column,
              label: f.label,
              lang: f.lang,
              value: String(row[f.column] ?? ""),
            }))}
          />
        </FlowPart>
      </FlowBody>
    </Flow>
  );
}
