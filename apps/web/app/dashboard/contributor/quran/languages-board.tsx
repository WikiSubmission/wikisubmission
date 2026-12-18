import "server-only";

import { atLeast } from "@ws/db";
import { getViewer } from "../../../../lib/auth/server";
import { covers } from "../../../../lib/dashboard/contributions";
import { viewerGrants, viewerRequests } from "../../../../lib/dashboard/contributions-server";
import { LANGUAGES } from "../../../../lib/dashboard/quran-data";
import { LanguagesTable } from "./languages-table";
import { languageHref } from "./links";
import { languageProgress } from "./reads";

/** The language every other is translated from. */
const SOURCE = "english";

/**
 * The Quran's languages, as the reader offers them: each a row with how many of the verses,
 * subtitles, footnotes and sura titles it has of English's (`LanguagesTable`, which ranks them by
 * progress). English is a row too, whole by definition, since its sheet holds its editions,
 * credits, recitations and export as every language's does. A row opens the language. A
 * translation the viewer may write carries the check seal after its name; one they may not,
 * Request to edit at the row's end for a contributor (Requested once asked). English is the
 * source, a developer's to correct in Data, so it is asked for nowhere here. A developer and
 * above write every one and see neither.
 */
export async function LanguagesBoard() {
  const [{ whole, languages }, viewer, grants, requests] = await Promise.all([
    languageProgress(),
    getViewer(),
    viewerGrants(),
    viewerRequests(),
  ]);
  const held = new Map(languages.map((l) => [l.language, l]));
  const everything = atLeast(viewer?.role, "developer");
  const asking = atLeast(viewer?.role, "contributor") && !everything;
  const writes = (id: string) =>
    !everything && id !== SOURCE && covers(grants, "quran-translations", id);
  const asked = (id: string) =>
    requests.some((r) => r.concern === "quran-translations" && (r.scope === id || r.scope === ""));
  return (
    <LanguagesTable
      asking={asking}
      whole={whole}
      rows={LANGUAGES.map((l) => {
        const p = held.get(l.id);
        return {
          id: l.id,
          href: languageHref(l.id),
          name: l.native === l.label ? l.label : `${l.label}, ${l.native}`,
          label: l.label,
          verses: p?.verses ?? 0,
          subtitles: p?.subtitles ?? 0,
          footnotes: p?.footnotes ?? 0,
          titles: p?.titles ?? 0,
          writes: writes(l.id),
          canAsk: asking && l.id !== SOURCE && !writes(l.id),
          asked: asked(l.id),
        };
      })}
    />
  );
}
