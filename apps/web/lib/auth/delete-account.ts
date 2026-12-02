import "server-only";

import { NOT_DELETED } from "../../content/errors";
import { AVATAR_BUCKET } from "../avatars";
import { type AppleRevocation, revokeApple } from "./apple";
import type { authClient } from "./server";

/** A deletion's outcome: refused with the settings' words, or done, with the Apple link's end. */
export type Deletion = { refused: string } | { refused: null; apple: AppleRevocation | "none" };

type Client = Awaited<ReturnType<typeof authClient>>;

/**
 * Deletes the account the client acts as, through the database's `delete_account`, then removes
 * the pictures it chose from the avatars bucket and ends its Sign in with Apple link when the app
 * sent a fresh Apple code (`none` without one). The deletion comes first and never waits on the
 * files or on Apple: a refused deletion leaves the account, its pictures and its link, and a
 * failed revocation leaves a deleted account whose link the person can remove in their Apple ID's
 * settings, which the answer says (`apple`). The last admin is refused. `account` is the id the
 * client acts as.
 */
export async function deleteAccount(
  db: Client,
  account: string,
  appleCode?: string | null,
): Promise<Deletion> {
  const { error } = await db.rpc("delete_account");
  if (!error) {
    await removePictures(db, account);
    return { refused: null, apple: appleCode ? await revokeApple(appleCode) : "none" };
  }
  if (error.message.includes("last admin")) return { refused: "Make someone else an admin first." };
  console.error("delete account:", error);
  return { refused: NOT_DELETED };
}

/**
 * The account's folder in the avatars bucket emptied. Storage has no tie to the account, so its
 * files outlive it unless removed here. The session's token still holds for the moment after the
 * deletion, and the bucket's policies ask only that the folder be the token's own, so the person's
 * own client removes them; the site holds no key that could. A failure is logged and never undoes
 * the deletion.
 */
async function removePictures(db: Client, account: string) {
  try {
    const bucket = db.storage.from(AVATAR_BUCKET);
    for (;;) {
      // Each successful removal shifts the remaining files to the first page.
      const { data, error } = await bucket.list(account, {
        limit: 1000,
        sortBy: { column: "name", order: "asc" },
      });
      if (error) throw error;
      if (!data.length) return;
      const removed = await bucket.remove(data.map((f) => `${account}/${f.name}`));
      if (removed.error) throw removed.error;
    }
  } catch (error) {
    console.error("delete account, pictures:", error);
  }
}
