// Copy every object in the library bucket to a directory, at the same path. A copy already there at
// the same size is kept; a new or changed one streams to a temporary file and takes its place
// whole, so a run cut short leaves nothing half written. A file named by its SHA-256 (as every
// kept file is) is checked against it. Nothing is ever deleted here: a file removed from the
// bucket stays in the copy. Run through library-backup.sh, which supplies the address and key.
import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

const BUCKET = "library";
const PAGE = 1000;
const url = process.env.LIBRARY_URL;
const key = process.env.LIBRARY_KEY;
const root = process.argv[2];
if (!url || !key || !root) throw new Error("Run through pnpm db library:backup <directory>");
const auth = { apikey: key, authorization: `Bearer ${key}` };

/** Every object under a prefix, folders walked, as Storage's list answers them. */
async function* objects(prefix = "") {
  for (let offset = 0; ; offset += PAGE) {
    const response = await fetch(`${url}/storage/v1/object/list/${BUCKET}`, {
      method: "POST",
      headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify({
        prefix,
        limit: PAGE,
        offset,
        sortBy: { column: "name", order: "asc" },
      }),
    });
    if (!response.ok)
      throw new Error(`list ${prefix || "/"}: ${response.status} ${await response.text()}`);
    const items = await response.json();
    for (const item of items) {
      const name = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) yield* objects(name);
      else yield { name, size: Number(item.metadata?.size ?? -1) };
    }
    if (items.length < PAGE) return;
  }
}

const sizeOf = (path) =>
  stat(path).then(
    (s) => s.size,
    () => -1,
  );
const encode = (name) => name.split("/").map(encodeURIComponent).join("/");

let files = 0;
let copied = 0;
let bytes = 0;
for await (const object of objects()) {
  files += 1;
  const dest = join(root, object.name);
  if (!dest.startsWith(`${root}/`))
    throw new Error(`refusing a path outside the copy: ${object.name}`);
  if (object.size >= 0 && (await sizeOf(dest)) === object.size) continue;
  const response = await fetch(
    `${url}/storage/v1/object/authenticated/${BUCKET}/${encode(object.name)}`,
    {
      headers: auth,
    },
  );
  if (!response.ok || !response.body) throw new Error(`${object.name}: ${response.status}`);
  await mkdir(dirname(dest), { recursive: true });
  const part = `${dest}.part`;
  const hash = createHash("sha256");
  try {
    await pipeline(
      Readable.fromWeb(response.body),
      new Transform({
        transform(chunk, _encoding, done) {
          hash.update(chunk);
          done(null, chunk);
        },
      }),
      createWriteStream(part),
    );
    const named = object.name.match(/(?:^|\/)([0-9a-f]{64})\.[a-z0-9]+$/)?.[1];
    if (named && named !== hash.digest("hex"))
      throw new Error(`${object.name}: its bytes do not match its name`);
    await rename(part, dest);
  } catch (error) {
    await rm(part, { force: true });
    throw error;
  }
  copied += 1;
  bytes += await sizeOf(dest);
}
console.log(JSON.stringify({ bucket: BUCKET, files, copied, bytes, into: root }));
