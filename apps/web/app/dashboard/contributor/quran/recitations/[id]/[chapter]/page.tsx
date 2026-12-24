import { TRANSLATIONS, type Translation } from "@ws/quran";
import { notFound } from "next/navigation";
import { supabaseEnv } from "../../../../../../../lib/auth/env";
import { pageMeta } from "../../../../../../../lib/meta/page-meta";
import { RECITER_ID, recitationUrl } from "../../../../../../../lib/quran/recitations";
import { requireTool } from "../../../../../_frame/access";
import { recitationSuraHref } from "../../../links";
import { recitationSura } from "../../../reads";
import { SuraPage } from "./sura";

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

export default async function RecitationSuraRoute({ params }: Params) {
  const p = await params;
  const chapter = Number(p.chapter);
  await requireTool("quran-recitations", recitationSuraHref(p.id, chapter));
  if (!RECITER_ID.test(p.id) || !Number.isInteger(chapter)) notFound();
  const sura = await recitationSura(p.id, chapter);
  if (!sura) notFound();
  const { url } = supabaseEnv();
  const words = TRANSLATIONS[sura.reciter.language as Translation];
  return (
    <SuraPage
      key={`${p.id} ${chapter}`}
      reciter={{ id: p.id, name: sura.reciter.name }}
      chapter={chapter}
      title={sura.title}
      last={sura.last}
      lang={words?.lang ?? "ar"}
      verses={sura.verses.map((v) => ({
        verse: v.verse,
        text: v.text,
        // Its last change is in its address, so a file replaced is not heard as it was.
        src: v.updated
          ? `${recitationUrl(url, p.id, chapter, v.verse)}?v=${encodeURIComponent(v.updated)}`
          : null,
      }))}
    />
  );
}
