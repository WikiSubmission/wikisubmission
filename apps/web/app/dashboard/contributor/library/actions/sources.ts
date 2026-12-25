"use server";

// A work's sources on the Library's dashboard: a file or a link added, a linked file hosted here
// as the work's own copy, a kept file replaced by a newer one, and a source removed.

import { isUuid } from "@ws/db";
import { authClient, requireViewer } from "../../../../../lib/auth/server";
import { toolById } from "../../../../../lib/dashboard/tools";
import { HOST_LIMIT, linkHostable } from "../../../../../lib/library/files";
import { type PublicResponse, publicFetch } from "../../../../../lib/public-fetch";
import { refusal, sourceRefused } from "./common";
import type { SourceInput } from "./works";

/** The Works tool's own gate, so raising the tool's minimum moves its saves with it. */
const gate = () => requireViewer(toolById("library-works").minimum);

/** Add a source to a work and say which it became, so a link's file can be hosted at once. */
export async function addSource(
  work: string,
  revision: number,
  source: SourceInput,
): Promise<{ error: string } | { id: string }> {
  await gate();
  if (!isUuid(work) || sourceRefused(source)) return { error: "That source cannot be added." };
  const { data, error } = await (await authClient()).rpc("add_library_resource", {
    p_work: work,
    p_revision: revision,
    p_data: source,
  });
  const why = refusal(error);
  return why || !data ? { error: why ?? "Not added." } : { id: data };
}

/**
 * Host a copy of a linked file here: the server fetches it from its public address (a kept kind
 * of file, at most what the edge carries in one request), keeps it in Storage under its hash as
 * the contributor would, and adds it to the work as its own copy beside the link, which stays as
 * a backup. The answer is why it could not be, or null.
 */
export async function hostLink(work: string, revision: number, resource: string) {
  await gate();
  if (!isUuid(work) || !isUuid(resource)) return "Choose a link.";
  const db = await authClient();
  const { data: link, error } = await db
    .from("library_resources")
    .select("id,kind,label,url")
    .eq("id", resource)
    .eq("work_id", work)
    .maybeSingle();
  if (error || !link?.url) return "Choose a link.";
  const file = linkHostable(link.url);
  if (!file) return "Only a file at a public https address can be hosted here.";
  let response: PublicResponse;
  try {
    response = await publicFetch(link.url, { timeout: 120_000 });
  } catch {
    return "The file could not be fetched from its address.";
  }
  if (response.status < 200 || response.status > 299 || !response.body)
    return `The address answered ${response.status}.`;
  const said = Number(response.headers.get("content-length"));
  if (said > HOST_LIMIT) {
    await response.body.cancel();
    return "The file is larger than 95 MB. Host it from the command line.";
  }
  const pieces: Uint8Array[] = [];
  let size = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > HOST_LIMIT) {
      await reader.cancel().catch(() => undefined);
      return "The file is larger than 95 MB. Host it from the command line.";
    }
    pieces.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const piece of pieces) {
    bytes.set(piece, at);
    at += piece.byteLength;
  }
  if (!size) return "The address answered an empty file.";
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const path = `files/${hash}.${file.ext}`;
  const kept = await db.storage
    .from("library")
    .upload(path, bytes, { contentType: file.media, upsert: false });
  if (kept.error && !/exists|duplicate/i.test(kept.error.message))
    return "The file could not be kept. Try again.";
  const generic = /^(original source|video|audio|pdf|youtube|file)$/i.test(link.label);
  const added = await db.rpc("add_library_resource", {
    p_work: work,
    p_revision: revision,
    p_data: {
      kind: file.kind,
      label: (generic || !link.label ? file.name : link.label).slice(0, 500),
      storage_path: path,
      file_hash: hash,
      media_type: file.media,
      size_bytes: size,
    },
  });
  return refusal(added.error);
}

/** A newer file in a kept source's place, at the same address, so a link to it goes on working. */
export async function replaceSource(
  work: string,
  revision: number,
  resource: string,
  source: SourceInput,
) {
  await gate();
  if (!isUuid(work) || !isUuid(resource) || !source.storage_path || sourceRefused(source))
    return "Choose a file.";
  const { error } = await (await authClient()).rpc("replace_library_resource", {
    p_work: work,
    p_revision: revision,
    p_resource: resource,
    p_data: source,
  });
  return refusal(error);
}

export async function removeSource(work: string, revision: number, resource: string) {
  await gate();
  if (!isUuid(work) || !isUuid(resource)) return "Choose a source.";
  const { error } = await (await authClient()).rpc("remove_library_resource", {
    p_work: work,
    p_revision: revision,
    p_resource: resource,
  });
  return refusal(error);
}
