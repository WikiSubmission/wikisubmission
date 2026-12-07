import { PageSheetFooter } from "@ws/reader";
import { VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { supabaseEnv } from "../../../../../../../lib/auth/env";
import { pageMeta } from "../../../../../../../lib/meta/page-meta";
import { RECITER_ID } from "../../../../../../../lib/quran/recitations";
import { requireTool } from "../../../../../_frame/access";
import { SheetTitle } from "../../../../../_frame/sheet-frame";
import { Group } from "../../../../../_frame/tab-page";
import { recitationHref, recitationSuraHref } from "../../../links";
import { recitationSura } from "../../../reads";
import { RecitationUpload } from "../recitation-upload";
import { RemoveFiles } from "../remove-files";
import { VerseFiles } from "../verse-files";

type Params = { params: Promise<{ id: string; chapter: string }> };

export async function generateMetadata({ params }: Params) {
  const { id, chapter } = await params;
  return pageMeta({
    kind: "page",
    title: `Sura ${chapter} recitation`,
    description: "One sura of a recitation: each verse's words and file, to hear, add or replace.",
    path: recitationSuraHref(id, Number(chapter)),
    index: false,
  });
}

/**
 * One sura of a recitation, a page within its sheet: every verse with its words in the
 * recitation's language, its file to hear, and the way to add, replace or remove it; removing the
 * whole sura's files at once (asked first) leads the sheet's footer. The whole
 * sura plays from its first file on, each verse marked as it is heard, which is how a reciter's
 * feedback is gathered.
 */
export default async function RecitationSuraPage({ params }: Params) {
  const p = await params;
  const chapter = Number(p.chapter);
  await requireTool("quran-recitations", recitationSuraHref(p.id, chapter));
  if (!RECITER_ID.test(p.id) || !Number.isInteger(chapter)) notFound();
  const sura = await recitationSura(p.id, chapter);
  if (!sura) notFound();
  const held = sura.verses.filter((v) => v.updated !== null).length;
  return (
    <>
      <SheetTitle
        title={`${chapter}. ${sura.title}`}
        caption={sura.reciter.name}
        back={{ label: sura.reciter.name, href: recitationHref(p.id) }}
      />
      {held ? (
        <PageSheetFooter>
          <div className="me-auto">
            <RemoveFiles reciter={p.id} name={sura.reciter.name} chapter={chapter} held={held} />
          </div>
        </PageSheetFooter>
      ) : null}
      <VStack spacing="lg">
        <Group id="files" title="Files">
          <RecitationUpload reciter={p.id} />
        </Group>
        <VerseFiles
          reciter={p.id}
          chapter={chapter}
          language={sura.reciter.language}
          backend={supabaseEnv().url}
          verses={sura.verses}
        />
      </VStack>
    </>
  );
}
