import { toolById } from "../../../../lib/dashboard/tools";

/** What a new track's steps could not finish, in the words its sheet says it with. */
export const MISSED = {
  recording: "its recording",
  cover: "its cover",
  publishing: "publishing it",
} as const;
export type Missed = keyof typeof MISSED;

/**
 * A track's sheet, an artist's and a genre's. A new track's sheet carries what its steps could not
 * finish (`missed`), since a toast on the steps would leave with them.
 */
export const trackSheet = (id: string, missed: readonly Missed[] = []) =>
  `${toolById("music-tracks").href}/${id}${missed.length ? `?missed=${missed.join(",")}` : ""}`;
export const artistSheet = (id: string) => `${toolById("music-artists").href}/${id}`;
export const genreSheet = (id: string) => `${toolById("music-genres").href}/${id}`;
/** The New track steps, in the sheet over the Tracks list. */
export const newTrackHref = `${toolById("music-tracks").href}/new`;
