"use client";

import { Button, HStack, Text, useToast, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Failure } from "../../../../../../components/failure";
import { browserAuth } from "../../../../../../lib/auth/client";
import { count, plural } from "../../../../../../lib/format";
import { isVerseFile, RECITATION_BUCKET } from "../../../../../../lib/quran/recitations";
import { EditOnly } from "../../../../_frame/edit-access";
import { LARGEST, NEW_MAX_AGE, REPLACED_MAX_AGE, taken } from "./verse-storage";

/** Names enough to find the rest by, with how many more there are. */
const listed = (names: string[]) =>
  names.length > 8
    ? `${names.slice(0, 8).join(", ")} and ${names.length - 8} more`
    : names.join(", ");

/** Uploads in flight at once: each a verse, a small file, so the wait is the round trip. */
const AT_ONCE = 6;

type Run = { done: number; of: number; failed: string[]; skipped: string[] };

/**
 * A recitation's files, added from the computer: a folder, or files chosen together, each named
 * for its verse (`2-255.mp3`, a sura's unnumbered opening `2-0.mp3`). A file named for a verse
 * the recitation has replaces it, kept by caches for an hour rather than a week; any other name,
 * a padded one (`002-255.mp3`) or a verse the sura lacks, is left out and named. They go straight to
 * Storage as the contributor, a few at once, with a count as they go, and the sheet reads again
 * at the end. The outcome is a toast: what was added and what was left out, or, where any failed,
 * the names to add again.
 */
export function RecitationUpload({ reciter }: { reciter: string }) {
  const router = useRouter();
  const folder = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const { toast, show } = useToast();
  const busy = Boolean(run && run.done < run.of);

  const send = async (chosen: FileList | null) => {
    const all = [...(chosen ?? [])];
    const verses = all.filter((f) => isVerseFile(f.name) && f.size <= LARGEST);
    const skipped = all
      .filter((f) => !verses.includes(f) && !f.name.startsWith("."))
      .map((f) => f.name);
    const state: Run = { done: 0, of: verses.length, failed: [], skipped };
    setWhy(null);
    setRun({ ...state });
    const bucket = browserAuth().storage.from(RECITATION_BUCKET);
    const queue = [...verses];
    await Promise.all(
      Array.from({ length: AT_ONCE }, async () => {
        for (let f = queue.shift(); f; f = queue.shift()) {
          const path = `${reciter}/${f.name}`;
          let { error } = await bucket.upload(path, f, {
            contentType: "audio/mpeg",
            cacheControl: NEW_MAX_AGE,
            upsert: false,
          });
          if (error && taken(error))
            ({ error } = await bucket.upload(path, f, {
              contentType: "audio/mpeg",
              cacheControl: REPLACED_MAX_AGE,
              upsert: true,
            }));
          if (error) state.failed.push(f.name);
          state.done += 1;
          setRun({ ...state, failed: [...state.failed] });
        }
      }),
    );
    const left = skipped.length
      ? ` Left out, not named for a verse or past 25 MB: ${listed(skipped)}.`
      : "";
    if (state.failed.length) setWhy(`Not added: ${listed(state.failed)}.${left}`);
    else show(`Added ${plural(state.done, "file", "files")}.${left}`);
    setRun(null);
    router.refresh();
  };

  return (
    <VStack spacing="sm" alignment="leading">
      <Failure why={why} />
      {toast}
      <EditOnly>
        <HStack spacing="sm" wrap>
          <Button disabled={busy} onClick={() => folder.current?.click()}>
            Add a folder
          </Button>
          <Button disabled={busy} onClick={() => files.current?.click()}>
            Add files
          </Button>
        </HStack>
      </EditOnly>
      <input
        ref={folder}
        type="file"
        hidden
        multiple
        // A folder's files, every one, which the names then sort.
        {...{ webkitdirectory: "" }}
        onChange={(e) => {
          void send(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={files}
        type="file"
        hidden
        multiple
        accept="audio/mpeg,.mp3"
        onChange={(e) => {
          void send(e.target.files);
          e.target.value = "";
        }}
      />
      <Text font="caption" role="status">
        {busy && run
          ? `Adding ${count(run.done)} of ${count(run.of)}.`
          : "A file a verse, named for it: 2-255.mp3, and 2-0.mp3 for a sura's opening."}
      </Text>
    </VStack>
  );
}
