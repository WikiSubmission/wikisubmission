import { notFound } from "next/navigation";
import { supabaseEnv } from "../../../../../../lib/auth/env";
import {
  mayContribute,
  viewerRequests,
} from "../../../../../../lib/dashboard/contributions-server";
import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { RECITER_ID, recitationUrl, reciterPicture } from "../../../../../../lib/quran/recitations";
import { requireTool } from "../../../../_frame/access";
import { recitationHref } from "../../links";
import { recitation } from "../../reads";
import { RecitationPage } from "./recitation";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  return pageMeta({
    kind: "page",
    title: "Recitation",
    description:
      "One recitation of the Quran: the reciter, its files by sura, whether readers hear it, and its place in Studio.",
    path: recitationHref((await params).id),
    index: false,
  });
}

export default async function RecitationRoute({ params }: Params) {
  const id = (await params).id;
  await requireTool("quran-recitations", recitationHref(id));
  if (!RECITER_ID.test(id)) notFound();
  const [r, studio, requests] = await Promise.all([
    recitation(id),
    mayContribute("studio"),
    viewerRequests(),
  ]);
  if (!r) notFound();
  return (
    <RecitationPage
      key={id}
      recitation={r}
      picture={reciterPicture(supabaseEnv().url, r)}
      drawn={r.pictures.map((p) => ({
        ...p,
        src: reciterPicture(supabaseEnv().url, { picture_path: p.path }),
      }))}
      src={r.suras[0]?.held ? recitationUrl(supabaseEnv().url, id, 1, 1) : null}
      studio={{ may: studio, asked: requests.some((q) => q.concern === "studio") }}
    />
  );
}
