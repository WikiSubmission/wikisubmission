import "server-only";

import { libraryShelvesKept } from "../library";
import { type Scope, scopesOf } from "./scopes";

/**
 * The scopes a request sees: Everything, then the Library's sections in their own order, as the
 * shelves have them. Read as a reader, so the list is the one every visitor gets.
 */
export async function siteScopes(): Promise<Scope[]> {
  try {
    return scopesOf(await libraryShelvesKept());
  } catch {
    // Without the Library the search still reaches everything.
    return scopesOf([]);
  }
}
