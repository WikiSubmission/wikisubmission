import { toolById } from "../../../../lib/dashboard/tools";

/** A track's sheet, an artist's and a genre's. */
export const trackSheet = (id: string) => `${toolById("music-tracks").href}/${id}`;
export const artistSheet = (id: string) => `${toolById("music-artists").href}/${id}`;
export const genreSheet = (id: string) => `${toolById("music-genres").href}/${id}`;
/** The New track steps, in the sheet over the Tracks list. */
export const newTrackHref = `${toolById("music-tracks").href}/new`;
