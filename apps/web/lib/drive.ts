/** A file in a public Google Drive folder, as the site links it. */
export interface DriveFile {
  id: string;
  /** The file's name without its extension. */
  name: string;
  /** The day the file last changed, as an ISO date. */
  modified: string;
  href: string;
}

/** Drive answers a thousand files a page at most; ten pages is past any folder the site keeps. */
const PAGE_SIZE = 1000;
const MAX_PAGES = 10;

/** A Drive answer slower than this is a failure, so a hung request never holds the page open. */
const TIMEOUT_MS = 5000;

/**
 * Every file in a folder shared with anyone who has the link, listed with an API key in the
 * order asked, page after page. A failed, slow or malformed answer throws rather than reading as
 * an empty folder, so a caller that caches the result never keeps a failure.
 */
export async function listDriveFolder(
  { key, folder, orderBy }: { key: string; folder: string; orderBy: string },
  get: typeof fetch = fetch,
): Promise<DriveFile[]> {
  const files: DriveFile[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const params = new URLSearchParams({
      q: `'${folder}' in parents and trashed = false`,
      fields: "nextPageToken,files(id,name,modifiedTime,webViewLink)",
      orderBy,
      pageSize: String(PAGE_SIZE),
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
      key,
      ...(pageToken ? { pageToken } : {}),
    });
    const response = await get(`https://www.googleapis.com/drive/v3/files?${params}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Drive answered ${response.status}`);
    const body = (await response.json()) as {
      nextPageToken?: string;
      files?: Array<{ id: string; name: string; modifiedTime: string; webViewLink: string }>;
    };
    for (const file of body.files ?? []) {
      files.push({
        id: file.id,
        name: file.name.replace(/\.[a-z0-9]+$/i, ""),
        modified: file.modifiedTime.slice(0, 10),
        href: file.webViewLink,
      });
    }
    pageToken = body.nextPageToken;
    if (!pageToken) return files;
  }
  console.warn(`drive: folder ${folder} holds more than ${PAGE_SIZE * MAX_PAGES} files`);
  return files;
}
