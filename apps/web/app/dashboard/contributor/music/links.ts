import { toolById } from "../../../../lib/dashboard/tools";

const { href } = toolById("music");

export const musicHome = href;
export const trackPage = (id: string) => `${href}/${id}`;
export const soundPage = (id: string) => `${href}/sounds/${id}`;
export const artistsHome = toolById("music-artists").href;
export const genresHome = toolById("music-genres").href;
export const artistPage = (id: string) => `${artistsHome}/${id}`;
export const genrePage = (id: string) => `${genresHome}/${id}`;
/** The Line at Music's head with a sound chosen, for a track in it. */
export const trackIn = (sound: string) => `${href}?sound=${sound}`;
