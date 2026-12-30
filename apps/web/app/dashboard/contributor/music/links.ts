import type { Coded } from "../../../../lib/dashboard/coded.ts";
import { toolById } from "../../../../lib/dashboard/tools.ts";

const { href } = toolById("music");

export const musicHome = href;
export const trackPage = (t: Coded) => `${href}/${t.code}`;
export const soundPage = (s: Coded) => `${href}/sounds/${s.code}`;
export const artistsHome = toolById("music-artists").href;
export const genresHome = toolById("music-genres").href;
export const artistPage = (a: Coded) => `${artistsHome}/${a.code}`;
export const genrePage = (g: Coded) => `${genresHome}/${g.code}`;
/** The Line at Music's head with a sound chosen, for a track in it. */
export const trackIn = (s: Coded) => `${href}?sound=${s.code}`;
