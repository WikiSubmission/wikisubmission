import { atLeast } from "@ws/db";
import { covers } from "../../../../lib/dashboard/contributions";
import { viewerGrants, viewerRequests } from "../../../../lib/dashboard/contributions-server";
import { LANGUAGES } from "../../../../lib/dashboard/quran-data";
import { requireTool, toolMeta } from "../../_frame/access";
import { EditGate } from "../../_frame/edit-gate";
import { LanguagesHome } from "./languages-home";
import { languageHref, SOURCE, workHref } from "./links";
import { languagePlace, languageProgress } from "./reads";

export const metadata = toolMeta("quran-translations");

/** The most languages the home finds the viewer's place in; past that each says it on its page. */
const PLACES = 3;

/**
 * The languages of the Quran. A translator's own come first, with the verse they go on from; then
 * those still being written and those that are whole. A contributor asks for a language at its row,
 * so the trail carries no Request to edit. A developer and above write every one.
 */
export default async function TranslationsPage() {
  const { viewer } = await requireTool("quran-translations");
  const [{ whole, languages }, grants, requests] = await Promise.all([
    languageProgress(),
    viewerGrants(),
    viewerRequests(),
  ]);
  const everything = atLeast(viewer.role, "developer");
  const writes = (id: string) =>
    !everything && id !== SOURCE && covers(grants, "quran-translations", id);
  const mine = LANGUAGES.filter((l) => writes(l.id));
  const places = await Promise.all(
    mine.slice(0, PLACES).map(async (l) => {
      const { resume, missing } = await languagePlace(l.id);
      const at = resume ?? missing;
      if (!at) return null;
      const [chapter, verse] = at.split(":").map(Number) as [number, number];
      return { id: l.id, label: l.label, at, href: workHref(l.id, chapter, verse) };
    }),
  );
  const held = new Map(languages.map((l) => [l.language, l]));
  return (
    <EditGate concern="quran-translations" asksInList>
      <LanguagesHome
        whole={whole}
        places={places.filter((p) => p !== null)}
        languages={LANGUAGES.map((l) => ({
          id: l.id,
          href: languageHref(l.id),
          mark: l.lang.toUpperCase(),
          label: l.label,
          native: l.native,
          verses: held.get(l.id)?.verses ?? 0,
          subtitles: held.get(l.id)?.subtitles ?? 0,
          footnotes: held.get(l.id)?.footnotes ?? 0,
          titles: held.get(l.id)?.titles ?? 0,
          writes: writes(l.id),
          canAsk: !everything && l.id !== SOURCE && !writes(l.id),
          asked: requests.some(
            (r) => r.concern === "quran-translations" && (r.scope === l.id || r.scope === ""),
          ),
        }))}
      />
    </EditGate>
  );
}
