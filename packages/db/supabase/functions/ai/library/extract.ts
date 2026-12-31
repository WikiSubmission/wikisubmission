import { NO_WORDS } from "../../_shared/contract/library.ts";
import { json } from "../../_shared/db.ts";
import { env } from "../../_shared/env.ts";
import { isUuid } from "../../_shared/ids.ts";
import { warn } from "../../_shared/log.ts";
import { AiError } from "../errors.ts";
import type { Caller } from "../tasks.ts";
import { publicDb, serviceDb } from "./db.ts";
import { fileMaterial } from "./sources.ts";

export interface ExtractInput {
  work: string;
  resource: string;
  revision: number;
}
export function readExtractInput(raw: unknown): ExtractInput {
  if (!raw || typeof raw !== "object") throw new AiError("input", "Choose a stored file");
  const input = raw as Record<string, unknown>;
  if (!isUuid(input.work) || !isUuid(input.resource) || !Number.isInteger(input.revision))
    throw new AiError("input", "Choose a stored file");
  return { work: input.work, resource: input.resource, revision: Number(input.revision) };
}
export async function extractResource(input: ExtractInput, caller: Caller, signal?: AbortSignal) {
  if (caller.anonymous) throw new AiError("auth", "Sign in as a contributor");
  const { data: allowed, error: denied } = await publicDb()
    .rpc("can_contribute", { p_concern: "library" })
    .setHeader("authorization", `Bearer ${caller.token}`);
  if (denied || allowed !== true)
    throw new AiError("auth", "Library editing permission is required");
  const db = serviceDb();
  const { data: resource, error } = await db
    .from("library_resources")
    .select("*")
    .eq("id", input.resource)
    .eq("work_id", input.work)
    .single();
  if (error || !resource.storage_path) throw new AiError("input", "Choose an uploaded file");
  const bound = 50 * 1024 * 1024;
  if (resource.size_bytes !== null && resource.size_bytes > bound)
    throw new AiError("input", "The file must be 50 MB or smaller");
  const controller = new AbortController();
  const response = await fetch(
    `${env("SUPABASE_URL", "optional")}/storage/v1/object/authenticated/library/${resource.storage_path.split("/").map(encodeURIComponent).join("/")}`,
    {
      headers: {
        apikey: env("SUPABASE_ANON_KEY", "optional") ?? "",
        authorization: `Bearer ${caller.token}`,
      },
      signal: AbortSignal.any([
        controller.signal,
        AbortSignal.timeout(60_000),
        ...(signal ? [signal] : []),
      ]),
    },
  );
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new AiError("upstream", "Could not read the uploaded file");
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    if (Number(response.headers.get("content-length")) > bound)
      throw new AiError("input", "The file must be 50 MB or smaller");
    for await (const chunk of response.body) {
      size += chunk.byteLength;
      if (size > bound) throw new AiError("input", "The file must be 50 MB or smaller");
      chunks.push(chunk);
    }
  } finally {
    controller.abort();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    const parts = (await fileMaterial(bytes, resource.storage_path)).filter((p) => p.body.trim());
    if (!parts.length) throw new AiError("input", NO_WORDS);
    // The write acts as the contributor, so the normal role and stale-editor checks still hold.
    const { error: save } = await publicDb()
      .rpc("replace_library_text", {
        p_work: input.work,
        p_revision: input.revision,
        p_parts: json(parts),
      })
      .setHeader("authorization", `Bearer ${caller.token}`);
    if (save)
      throw new AiError(
        "input",
        save.message.includes("changed since")
          ? "The work changed. Reload before extracting."
          : save.message,
      );

    return { work: input.work, parts: parts.length };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    warn("library extraction", message.slice(0, 1000));
    throw error;
  }
}
