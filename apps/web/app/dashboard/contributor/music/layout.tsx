import type { ReactNode } from "react";
import { requireTab } from "../../_frame/access";
import { EditGate } from "../../_frame/edit-gate";
import { TabMain } from "../../_frame/tab-page";
import { ToolPanel } from "../../_frame/tool-panel";
import { ArtistsBoard } from "./artists-board";
import { GenresBoard } from "./genres-board";
import { MusicRecords } from "./music-records";
import { TracksBoard } from "./tracks-board";

/**
 * The Music section, where contributors share tracks: Tracks, each a recording with its artist,
 * genre, year, words and why it may be shared; Artists; and Genres. A record is a sheet over its
 * table. Public at /music.
 */
export default async function MusicLayout({ children }: { children: ReactNode }) {
  await requireTab("music");
  return (
    <TabMain>
      <ToolPanel>
        {/* Editable by a grant of the music; read only otherwise, with the way to ask. */}
        <EditGate concern="music">
          <MusicRecords
            tracks={<TracksBoard />}
            artists={<ArtistsBoard />}
            genres={<GenresBoard />}
          >
            {children}
          </MusicRecords>
        </EditGate>
      </ToolPanel>
    </TabMain>
  );
}
