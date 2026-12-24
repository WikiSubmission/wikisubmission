import { browserAuth } from "../../../../lib/auth/client";
import { supabaseEnv } from "../../../../lib/auth/env";
import { BUCKET, fileInfo } from "../../../../lib/studio";

export async function transfer(
  file: File,
  account: string,
  existing: string | undefined,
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
  let id = existing;
  if (!id) {
    const { data, error } = await client.rpc("start_studio_asset", {
      p_filename: file.name,
      p_bytes: file.size,
      p_medium: info.medium,
      p_title: info.title,
    });
    if (error) throw new Error("Could not start this draft. Check your Studio access.");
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
  return id;
}
