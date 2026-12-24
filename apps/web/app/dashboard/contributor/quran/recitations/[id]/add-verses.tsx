"use client";

import { useRouter } from "next/navigation";
import { type Ref, useState } from "react";
import { count, plural } from "../../../../../../lib/format";
import { verseOfFile } from "../../../../../../lib/quran/recitations";
import { useFlow } from "../../../../_frame/flow";
import { UploadCard, type UploadHandle } from "../../../../_frame/flow/upload-card";
import { useUnsaved } from "../../../../_frame/unsaved";
import { keepUp } from "./studio-actions";
import { LARGEST, putVerse } from "./verse-storage";

/** Names enough to find the rest by, with how many more there are. */
const listed = (names: string[]) =>
  names.length > 5
    ? `${names.slice(0, 5).join(", ")} and ${names.length - 5} more`
    : names.join(", ");

/** Uploads in flight at once: each a verse, a small file, so the wait is the round trip. */
const AT_ONCE = 6;

/**
 * Where a recitation's verses come in: files or whole folders, each file known by its name
 * (`verseOfFile`). One for a verse already here replaces it. They go straight to Storage as the
 * contributor, a few at once. What no verse was found for, what came twice and what failed are
 * named at the end, since the rest are in.
 */
export function AddVerses({
  ref,
  reciter,
  chapter,
}: {
  ref?: Ref<UploadHandle>;
  reciter: string;
  /** The one sura whose verses belong here, on its own page. */
  chapter?: number;
}) {
  const { say } = useFlow();
  const router = useRouter();
  const [at, setAt] = useState<{ done: number; of: number } | null>(null);
  useUnsaved(at !== null);

  const bring = async (files: File[]) => {
    const verses = new Map<string, { file: File; chapter: number; verse: number }>();
    const left: string[] = [];
    for (const file of files) {
      // A computer's own hidden files come along with a folder and mean nothing.
      if (file.name.startsWith(".")) continue;
      const is = verseOfFile(file.name);
      const key = is ? `${is.chapter}-${is.verse}` : "";
      if (!is || file.size > LARGEST || verses.has(key) || (chapter && is.chapter !== chapter))
        left.push(file.name);
      else verses.set(key, { file, ...is });
    }
    const failed: string[] = [];
    const queue = [...verses.values()];
    const of = queue.length;
    let done = 0;
    if (of) setAt({ done, of });
    await Promise.all(
      Array.from({ length: AT_ONCE }, async () => {
        for (let v = queue.shift(); v; v = queue.shift()) {
          const why = await putVerse(reciter, v.chapter, v.verse, v.file).catch(() => "Not saved.");
          if (why) failed.push(v.file.name);
          done += 1;
          setAt({ done, of });
        }
      }),
    );
    setAt(null);
    // Its suras in Studio follow, where it is there.
    if (of) void keepUp(reciter).catch(() => {});
    const rest = left.length
      ? ` Left out, not one verse's name${chapter ? ` in sura ${chapter}` : ""}, there twice, or past 25 MB: ${listed(left)}.`
      : "";
    if (failed.length) say(`Not added: ${listed(failed)}.${rest}`, "danger");
    else if (of) say(`Added ${plural(of, "verse", "verses")}.${rest}`);
    else say(`Nothing was added.${rest}`, "danger");
    router.refresh();
  };

  return (
    <UploadCard
      {...(ref ? { ref } : {})}
      title={chapter ? `Add to sura ${chapter}` : "Add verses"}
      note={
        at
          ? `${count(at.done)} of ${count(at.of)} verses added`
          : `An MP3 for each verse, named for it: ${chapter ?? 2}-1.mp3 or ${String(chapter ?? 2).padStart(3, "0")}001.mp3.`
      }
      action="Add files"
      accept="audio/mpeg,.mp3"
      multiple
      folders
      busy={at !== null}
      bring={(files) => void bring(files)}
    />
  );
}
