import type { ReactNode } from "react";
import { NowPlayingBar } from "../../components/music/now-playing-bar";
import { RecitationProvider } from "../../components/reader/recitation";
import { RecitationRow } from "../../components/reader/recitation-row";
import { withFallback } from "../../content/fallback-suggestions";
import { supabaseEnv } from "../../lib/auth/env";
import {
  getAppendices,
  getChapters,
  getChatOpenings,
  getReciters,
  getSuggestions,
  readerDay,
} from "../../lib/quran";
import { getTopicsOrNone } from "../../lib/quran/topics";
import { Explore } from "./_explore/explore";
import { ReaderShell } from "./_shell/reader-shell";

/**
 * Every Quran route shares one frame, the reader's for the Quran's work (`lib/reader/work.ts`):
 * the front page as the base, and a sheet over it for whatever route is open. The base lives here
 * rather than in the front page's route so it outlives every navigation: opening a sura raises the
 * sheet over it, and lowering the sheet finds it where it was.
 * Its names are the English ones, as the cards show them; the reader's languages ride on the links.
 * One recitation player serves the whole frame, so a sura recited plays on between pages; the
 * site's music, when a track plays, stands in the same place.
 */
export default async function QuranLayout({ children }: { children: ReactNode }) {
  const day = await readerDay();
  // The questions the daily run chose open the chat too, so its openers are the front page's,
  // read with them in one request.
  const [chapters, appendices, chosen, openers, topics, reciters] = await Promise.all([
    getChapters("english"),
    getAppendices(),
    getSuggestions(day),
    getChatOpenings(day),
    getTopicsOrNone(),
    getReciters(),
  ]);
  const suggestions = withFallback(chosen);
  return (
    <div className="flex min-h-dvh flex-col">
      <RecitationProvider
        reciters={reciters}
        counts={chapters.map((c) => c.verses)}
        backend={supabaseEnv().url}
      >
        <ReaderShell
          work="quran"
          openers={openers}
          base={
            <>
              <Explore
                chapters={chapters}
                appendices={appendices}
                suggestions={suggestions}
                topics={topics}
              />
              {/* The players belong to the frame, so they stay above the dock with no sheet up. */}
              <RecitationRow />
              <NowPlayingBar />
            </>
          }
        >
          {children}
        </ReaderShell>
      </RecitationProvider>
    </div>
  );
}
