import "server-only";

import { revalidateTag } from "next/cache";
import { CACHE_TAG as COMMUNITIES_TAG } from "./communities";
import { LIBRARY_TAG } from "./library";
import { CACHE_TAG as NOTICES_TAG } from "./notices/server";
import { CACHE_TAG as QURAN_TAG } from "./quran";
import { CACHE_TAG as TRANSPARENCY_TAG } from "./transparency";

/** Every tag a content edit can make stale. A new cached section adds its tag here and nowhere else. */
const CONTENT_TAGS = [
  QURAN_TAG,
  LIBRARY_TAG,
  TRANSPARENCY_TAG,
  COMMUNITIES_TAG,
  NOTICES_TAG,
] as const;

/** Marks every cached content read stale. The "max" profile serves the kept copy once while a fresh one is made. */
export function refreshCaches() {
  for (const tag of CONTENT_TAGS) revalidateTag(tag, "max");
  return CONTENT_TAGS;
}
