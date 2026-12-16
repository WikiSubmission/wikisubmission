import "server-only";
import { createWsClient } from "@ws/db";
import { unstable_cache } from "next/cache";
import { type SignedDocumentKey, signedDocument } from "../content/signed-documents";
import { DIRECTORS } from "../content/transparency";
import { serverSupabaseEnv, supabaseEnv } from "./auth/env";
import { timedFetch } from "./db-fetch";

/** A director beneath a document: their name, and when they signed its text, or null while pending. */
export interface Signer {
  id: string;
  name: string;
  signedAt: string | null;
}

/** The tag every cached read of the signatures carries; a signing refreshes it. */
export const SIGNATURES_TAG = "document-signatures";

/** The directors of record, every one pending: what a page shows when the database names none. */
const pending = (): Signer[] => DIRECTORS.map((d) => ({ id: d.id, name: d.name, signedAt: null }));

async function read(key: SignedDocumentKey, version: string): Promise<Signer[]> {
  const db = createWsClient({ ...serverSupabaseEnv(), fetch: timedFetch });
  const { data, error } = await db.rpc("document_signers", {
    p_document: key,
    p_version: version,
  });
  if (error) throw new Error(`document_signers: ${error.message}`);
  return data.map((s) => ({ id: s.id, name: s.name, signedAt: s.signed_at }));
}

/**
 * Who signs a document's current text and who has, read as a stranger reads it. The directors are
 * the accounts with the board role; where the database names none, or cannot be read (a build
 * before the migration reaches it), the directors of record stand, every one pending, so a
 * governing document never fails to show for want of its signatures.
 */
export async function documentSigners(key: SignedDocumentKey): Promise<Signer[]> {
  const { version } = signedDocument(key);
  try {
    const signers = await unstable_cache(
      () => read(key, version),
      ["document-signers", key, version, supabaseEnv().url],
      { revalidate: 3600, tags: [SIGNATURES_TAG] },
    )();
    return signers.length ? signers : pending();
  } catch (error) {
    console.error(`signatures of ${key}:`, error);
    return pending();
  }
}

/** Whether every director has signed the text. */
export const adopted = (signers: readonly Signer[]) =>
  signers.length > 0 && signers.every((s) => s.signedAt !== null);
