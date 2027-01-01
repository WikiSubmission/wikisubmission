import type { Coded } from "../../../../lib/dashboard/coded.ts";
import { toolById } from "../../../../lib/dashboard/tools.ts";

const { href } = toolById("music");

export const musicHome = href;
export const trackPage = (t: Coded) => `${href}/${t.code}`;
export const artistsHome = toolById("music-artists").href;
export const genresHome = toolById("music-genres").href;
export const artistPage = (a: Coded) => `${artistsHome}/${a.code}`;
export const genrePage = (g: Coded) => `${genresHome}/${g.code}`;
