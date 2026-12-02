import "server-only";

import { libraryShelves } from "@ws/db";
import { unstable_cache } from "next/cache";
import { LIBRARY_TAG, publicLibrary } from "../library";
import { type Scope, scopesOf } from "./scopes";

const HOUR = 3600;

/** Read as a reader and kept an hour, since the root layout asks on every dynamic page. */
const shelves = () =>
  unstable_cache(() => libraryShelves(publicLibrary()), ["library-shelves"], {
    revalidate: HOUR,
    tags: [LIBRARY_TAG],
  })();

/**
 * The scopes a request sees: Everything, then the Library's sections in their own order, as the
 * shelves have them. Read as a reader, so the list is the one every visitor gets.
 */
export async function siteScopes(): Promise<Scope[]> {
  try {
    return scopesOf(await shelves());
  } catch {
    // Without the Library the search still reaches everything.
    return scopesOf([]);
  }
}
