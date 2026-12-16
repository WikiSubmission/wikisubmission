"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { isSignedDocument, signedDocument } from "../../../../content/signed-documents";
import { authClient } from "../../../../lib/auth/server";
import { toolById } from "../../../../lib/dashboard/tools";
import { SIGNATURES_TAG } from "../../../../lib/signatures";
import { requireTool } from "../../_frame/access";

/**
 * Signs a document's text as it stands, as the director asking. The text's date comes from the
 * registry here, never from the browser, so a signature is always for the text the site shows.
 * Answers what went wrong, or nothing.
 */
export async function signDocument(key: string): Promise<string | null> {
  await requireTool("signatures");
  if (!isSignedDocument(key)) return "No such document.";
  const document = signedDocument(key);
  const db = await authClient();
  const { error } = await db.rpc("sign_document", {
    p_document: document.key,
    p_version: document.version,
  });
  if (error) {
    console.error("sign_document:", error);
    return error.code === "42501" ? "Only a director signs a document." : NOT_SAVED_SHORT;
  }
  // The document's own page reads through the tag, so it follows with it.
  revalidateTag(SIGNATURES_TAG, { expire: 0 });
  revalidatePath(toolById("signatures").href);
  return null;
}
