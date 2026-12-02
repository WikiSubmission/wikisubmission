import "server-only";

import { unstable_cache } from "next/cache";
import { cache } from "react";
import { type DriveFile, listDriveFolder } from "./drive.ts";

/** Drive is cheap to ask and a rename should show the same morning: an hour, not the day the Quran keeps. */
const HOUR = 60 * 60;

/** Every cached transparency read carries this tag; `lib/cache.ts` marks it stale with the Quran's. */
export const CACHE_TAG = "transparency";

type PublishedDocument = DriveFile;

/** The two public folders on Google Drive: the founding documents, and the monthly bank statements. */
export type PublicFolder = "documents" | "statements";
const FOLDER_VARIABLE: Record<PublicFolder, string> = {
  documents: "TRANSPARENCY_FOLDER_ID",
  statements: "STATEMENTS_FOLDER_ID",
};

/** Newest first: by the file's date, or for the statements by name, which is the month (2026-04). */
const ORDER: Record<PublicFolder, string> = {
  documents: "modifiedTime desc",
  statements: "name desc",
};

/**
 * The files in one of the organization's public folders on Google Drive, newest first. Nothing is
 * uploaded or copied; the page links to the files where they are. Null when the folder cannot be
 * listed: its variables are unset, which is answered at once so setting them takes effect on the
 * next request after a restart, or Drive failed. A failure throws inside the cache, which keeps
 * only answers, so the next request asks Drive again rather than serving the failure for an hour.
 */
export const getPublishedDocuments = cache(
  async (which: PublicFolder): Promise<PublishedDocument[] | null> => {
    const key = process.env.GOOGLE_DRIVE_API_KEY;
    const folder = process.env[FOLDER_VARIABLE[which]];
    if (!key || !folder) {
      console.warn(
        `transparency: the ${which} folder: ${!key ? "GOOGLE_DRIVE_API_KEY" : FOLDER_VARIABLE[which]} is unset`,
      );
      return null;
    }
    try {
      return await unstable_cache(
        () => listDriveFolder({ key, folder, orderBy: ORDER[which] }),
        ["transparency-documents", which, folder],
        { revalidate: HOUR, tags: [CACHE_TAG] },
      )();
    } catch (error) {
      console.warn(`transparency: the ${which} folder: ${String(error)}`);
      return null;
    }
  },
);
