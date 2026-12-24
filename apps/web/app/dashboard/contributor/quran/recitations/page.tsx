import { supabaseEnv } from "../../../../../lib/auth/env";
import { mayContribute } from "../../../../../lib/dashboard/contributions-server";
import { recitationUrl, reciterPicture } from "../../../../../lib/quran/recitations";
import { requireTool, toolMeta } from "../../../_frame/access";
import { recitations } from "../reads";
import { RecitationsHome } from "./home";

export const metadata = toolMeta("quran-recitations");

/** Every recitation by language, and the way to add one. */
export default async function RecitationsPage() {
  await requireTool("quran-recitations");
  const [{ verses, list }, studio] = await Promise.all([recitations(), mayContribute("studio")]);
  const { url } = supabaseEnv();
  return (
    <RecitationsHome
      verses={verses}
      studio={studio}
      // Heard from its row by its first verse, where it has it.
      list={list.map((r) => ({
        ...r,
        src: r.opens ? recitationUrl(url, r.id, 1, 1) : null,
        picture: reciterPicture(url, r),
      }))}
    />
  );
}
