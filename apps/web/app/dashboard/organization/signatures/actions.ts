"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { isMark } from "../../../../components/signature-mark";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { isSignedDocument, signedDocument } from "../../../../content/signed-documents";
import { authClient } from "../../../../lib/auth/server";
import { toolById } from "../../../../lib/dashboard/tools";
import { SIGNATURES_TAG } from "../../../../lib/signatures";
import { requireTool } from "../../_frame/access";

const DIRECTORS_ONLY = "Only a director does this.";

/** The document's own page reads through the tag, so it follows with it. */
function refresh() {
  revalidateTag(SIGNATURES_TAG, { expire: 0 });
  revalidatePath(toolById("signatures").href);
}

/**
 * Signs a document's text as it stands, as the director asking, with the mark they drew and the
 * day they give. The text's date comes from the registry here, never from the browser, so a
 * signature is always for the text the site shows. Signing again replaces the signature.
 * Answers what went wrong, or nothing.
 */
export async function signDocument(key: string, mark: string, day: string): Promise<string | null> {
  await requireTool("signatures");
  if (!isSignedDocument(key)) return "No such document.";
  if (!isMark(mark)) return "Draw your signature first.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day)))
    return "Give the day you signed.";
  const document = signedDocument(key);
  const db = await authClient();
  const { error } = await db.rpc("sign_document", {
    p_document: document.key,
    p_version: document.version,
    p_mark: mark,
    p_signed_on: day,
  });
  if (error) {
    console.error("sign_document:", error);
    return error.code === "42501" ? DIRECTORS_ONLY : NOT_SAVED_SHORT;
  }
  refresh();
  return null;
}

/** Clears every signature of a document, so the directors sign afresh. Answers what went wrong, or nothing. */
export async function clearSignatures(key: string): Promise<string | null> {
  await requireTool("signatures");
  if (!isSignedDocument(key)) return "No such document.";
  const db = await authClient();
  const { error } = await db.rpc("clear_document_signatures", { p_document: key });
  if (error) {
    console.error("clear_document_signatures:", error);
    return error.code === "42501" ? DIRECTORS_ONLY : NOT_SAVED_SHORT;
  }
  refresh();
  return null;
}
