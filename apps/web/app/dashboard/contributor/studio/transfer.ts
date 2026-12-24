import { browserAuth } from "../../../../lib/auth/client";
import { supabaseEnv } from "../../../../lib/auth/env";
import { BUCKET, fileInfo, mediumIn, type Shelf } from "../../../../lib/studio";
import { keepStill } from "./stills";

export async function transfer(
  file: File,
  account: string,
  /** The file it goes on with, or the collection it starts in and its number there. */
  to: { id: string } | { album: string; shelf: Shelf; place: number | null },
  progress: (percent: number) => void,
) {
  const info = fileInfo(file.name, file.size);
  if ("error" in info) throw new Error(info.error);
  const client = browserAuth();
  const { url, key } = supabaseEnv();
  const endpoint = new URL("/storage/v1/upload/resumable", url);
  async function token() {
    const {
      data: { session },
    } = await client.auth.getSession();
    if (session?.user.id !== account) throw new Error("Sign in again with the same account.");
    return session.access_token;
  }
  await token();
  let id: string;
  if ("id" in to) id = to.id;
  else {
    const { data, error } = await client.rpc("start_studio_asset", {
      p_album: to.album,
      p_filename: file.name,
      p_bytes: file.size,
      p_medium: mediumIn(to.shelf, info),
      p_title: info.title,
      ...(to.place ? { p_place: to.place } : {}),
    });
    if (error) {
      if (error.code === "42501") throw new Error("This collection is closed to you.");
      throw new Error("Could not start this draft. Try again.");
    }
    id = data;
  }
  const { Upload } = await import("tus-js-client");
  const upload = new Upload(file, {
    endpoint: endpoint.href,
    chunkSize: 6 * 1024 ** 2,
    uploadDataDuringCreation: true,
    metadata: { bucketName: BUCKET, objectName: id, contentType: info.mime, cacheControl: "0" },
    fingerprint: async () =>
      [endpoint.origin, BUCKET, account, id, file.name, file.size, file.lastModified].join(":"),
    removeFingerprintOnSuccess: true,
    retryDelays: [0, 1000, 3000, 5000],
    onBeforeRequest: async (req) => {
      if (new URL(req.getURL()).origin !== endpoint.origin)
        throw new Error("Unexpected upload address.");
      req.setHeader("apikey", key);
      req.setHeader("authorization", `Bearer ${await token()}`);
    },
    onProgress: (sent, total) => progress(Math.floor((sent * 100) / total)),
  });
  const previous = await upload.findPreviousUploads();
  const match = previous.find(
    (p) =>
      p.metadata.objectName === id &&
      p.uploadUrl &&
      new URL(p.uploadUrl).origin === endpoint.origin,
  );
  if (match) upload.resumeFromPreviousUpload(match);
  await new Promise<void>((resolve, reject) => {
    upload.options.onSuccess = () => resolve();
    upload.options.onError = () =>
      reject(new Error("Upload interrupted. Open the draft to resume."));
    upload.start();
  });
  const { error } = await client.rpc("finish_studio_asset", { p_id: id });
  if (error) throw new Error("Open the draft to check the uploaded file.");
  if (/^(image|video)\//.test(info.mime)) {
    // Drawn from the file at hand. Without one the file is all there, and its page asks again.
    const src = URL.createObjectURL(file);
    await keepStill({ id, mime: info.mime, bytes: file.size }, src, new AbortController().signal)
      .catch((why: unknown) => console.warn("studio: no still for", id, why))
      .finally(() => URL.revokeObjectURL(src));
  }
  return id;
}
