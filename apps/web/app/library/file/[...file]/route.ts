import { namedBy } from "@ws/db";
import { authClient, bearerClient, bearerToken } from "../../../../lib/auth/server";
import {
  fileCache,
  fileDisposition,
  fileName,
  fileType,
  refusal,
} from "../../../../lib/library/files";
import { serveKept } from "../../../../lib/library/kept";

/**
 * A kept file, shown in the browser (a PDF in its viewer, a recording in its player) unless
 * `?download` asks to save it. The address is the row's code, or its id from before codes, then the file's name or nothing (`fileHref`
 * writes the name, so a tab and a viewer call the file by its title); only the first is read, and one whose
 * file was swapped for another leads on to it. The work's
 * policy is checked on every request, as the viewer (the browser's session, or the app's token
 * as it sends it): the row and the Storage object each answer only if the viewer may read them. The bytes stream from Storage as they arrive, a byte range at
 * a time when the browser asks for one, so a long book opens on its first page and a recording
 * seeks.
 */
async function serve(request: Request, { params }: { params: Promise<{ file: string[] }> }) {
  const [resource = "", ...name] = (await params).file;
  const named = namedBy(resource);
  if (!named) return refusal(404, "Not found");
  const asked = new URL(request.url).searchParams;
  const link = asked.get("link") ?? undefined;
  const bearer = bearerClient(request, link);
  const db = bearer ?? (await authClient(link));
  const { data: r, error } = await db
    .from("library_resources")
    .select("storage_path,media_type,label,file_hash,size_bytes,library_works(title,status,access)")
    .eq(named.by, named.key)
    .maybeSingle();
  if (error) {
    // A token Auth no longer takes (the app's, expired) is the asker's to renew, not an outage.
    if (bearer && error.code?.startsWith("PGRST3")) return refusal(401, "Sign in again.");
    console.error(`library file ${resource}: ${error.message}`);
    return refusal(503, "The Library is unavailable. Try again.");
  }
  if (!r?.storage_path) {
    // A file taken off its work for a newer one: its address leads to that one, else to the work.
    const { data } = await db.rpc("library_file_led", { p_address: named.key }).maybeSingle();
    if (!data) return refusal(404, "Not found");
    const to = data.file
      ? `/library/file/${[data.file, ...name.map(encodeURIComponent)].join("/")}`
      : `/library/work/${data.slug}`;
    return refusal(307, null, { location: `${to}${new URL(request.url).search}` });
  }

  const work = r.library_works;
  const { type, inline } = fileType(r.media_type);
  const download = asked.has("download");
  const headers = new Headers({
    "content-type": type,
    "content-disposition": fileDisposition(
      fileName(work?.title, r.label, r.media_type, r.storage_path),
      inline && !download,
    ),
    "cache-control": fileCache(work?.status === "published" && work.access === "public"),
    "accept-ranges": "bytes",
  });
  return serveKept(request, {
    what: `library file ${resource}`,
    ...(link && { link }),
    path: r.storage_path,
    hash: r.file_hash,
    size: r.size_bytes,
    token: async () =>
      bearerToken(request) ?? (await db.auth.getSession()).data.session?.access_token ?? null,
    headers,
  });
}

export const GET = serve;
export const HEAD = serve;
