// Upload prepared file copies without replacing anything. Apply import.sql through prod:run.

import { sha256Hex } from "../../_shared/hash.ts";
import { BATCH_MS, serviceDb } from "./db.ts";

const directory = Deno.args[0];
if (!directory) throw new Error("Supply the prepared directory");
const db = serviceDb(BATCH_MS);
const entries = JSON.parse(await Deno.readTextFile(`${directory}/uploads.json`)) as Array<{
  file: string;
  path: string;
  hash: string;
  media_type: string;
}>;
for (const entry of entries) {
  if (!/^[a-f0-9]{64}\.[a-z0-9]+$/.test(entry.file) || entry.path !== `retained/${entry.file}`)
    throw new Error("Invalid file manifest");
  const bytes = await Deno.readFile(`${directory}/${entry.file}`);
  if ((await sha256Hex(bytes)) !== entry.hash) throw new Error("Prepared file hash does not match");
  const { error } = await db.storage
    .from("library")
    .upload(entry.path, bytes, { contentType: entry.media_type, upsert: false });
  if (error) {
    const stored = await db.storage.from("library").download(entry.path);
    if (
      stored.error ||
      !stored.data ||
      (await sha256Hex(new Uint8Array(await stored.data.arrayBuffer()))) !== entry.hash
    )
      throw new Error(`File not uploaded: ${error.message}`);
  }
}
console.log(JSON.stringify({ files: entries.length, uploaded: true }));
