import "server-only";

import { promisify } from "node:util";
import { gzip } from "node:zlib";
import { buildCurrentPack, createWsClient, packManifest } from "@ws/db";
import { type PackId, type PackManifest, packLines } from "@ws/db/contract";
import { serverSupabaseEnv } from "../auth/env";
import { timedFetch } from "../db-fetch";

const zip = promisify(gzip);

/** Read through the public key, so a pack holds what a stranger may read and nothing more. */
const publicDb = () => createWsClient({ ...serverSupabaseEnv(), fetch: timedFetch });

/** How long the manifest is kept before the versions are asked again. */
const MANIFEST_MS = 60_000;
let manifest: { at: number; value: Promise<PackManifest> } | null = null;

/**
 * Every pack and its version (docs/Features/offline.md), asked of the database at most once a
 * minute however many apps ask, so an edit reaches them within the minute.
 */
export function currentManifest(): Promise<PackManifest> {
  if (!manifest || Date.now() - manifest.at > MANIFEST_MS) {
    const value = packManifest(publicDb());
    manifest = { at: Date.now(), value };
    value.catch(() => {
      if (manifest?.value === value) manifest = null;
    });
  }
  return manifest.value;
}

/** A pack's bytes, gzipped, and the version they are. */
export interface BuiltPack {
  version: string;
  bytes: Buffer;
}

/**
 * Each pack's newest build, kept gzipped in this process, so an app's download reads nothing of the
 * database; a build under way is shared by every request that waits for it. The web service runs
 * one process; a CDN cache rule on the versioned addresses would take the downloads off it.
 */
const built = new Map<PackId, { version?: string; pack: Promise<BuiltPack> }>();

/**
 * The pack as the manifest names it: the kept build where it is that version, else a new one,
 * labeled with the version its content was while it was read (`buildCurrentPack`). A build newer
 * than the manifest kept here means the content moved within the minute, so the manifest is asked
 * again; the caller answers only a request for the version it got.
 */
export async function currentPack(id: PackId): Promise<BuiltPack> {
  const named = (await currentManifest()).packs.find((p) => p.id === id)?.version;
  const kept = built.get(id);
  if (kept && (kept.version === undefined || kept.version === named)) return kept.pack;
  const slot: { version?: string; pack: Promise<BuiltPack> } = {
    pack: buildCurrentPack(publicDb(), id).then(async (pack) => {
      slot.version = pack.version;
      if (pack.version !== named) manifest = null;
      return { version: pack.version, bytes: await zip(packLines(pack)) };
    }),
  };
  built.set(id, slot);
  slot.pack.catch(() => {
    if (built.get(id) === slot) built.delete(id);
  });
  return slot.pack;
}
