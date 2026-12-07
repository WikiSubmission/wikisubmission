"use client";

import { Button, FieldDialog, HStack, ThinkingStar, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { type ReactNode, useRef, useState, useTransition } from "react";
import { Failure } from "../../../../components/failure";
import { browserAuth } from "../../../../lib/auth/client";
import { tried } from "../../../../lib/dashboard/refusals";
import { MUSIC_BUCKET, MUSIC_LARGEST } from "../../../../lib/music";
import { EditOnly } from "../../_frame/edit-access";

/** A file's type as the bucket takes it, by its own type or, failing that, its extension. */
export function typed(file: File, types: Readonly<Record<string, string>>) {
  if (types[file.type]) return { type: file.type, ext: types[file.type] as string };
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const type = Object.keys(types).find((t) => types[t] === ext);
  return type ? { type, ext } : null;
}

/**
 * A file sent from the computer straight to the music bucket as the contributor, under a new name
 * in the record's folder (so no cache keeps the one it replaces), then saved to the record by
 * `save` (an artist's picture removes the one before; a track's files stay for a sweep). `read`
 * reads what the record needs from the file first (a recording's length) and refuses one it cannot
 * read. While it goes, the buttons hold their words, closed, and the star turns beside them; the
 * sheet reads again at the end, and a refusal is said as a toast. With `remove`, Remove takes the
 * file away from the record, asked first, since it cannot come back.
 */
export function UploadFile<T>({
  folder,
  types,
  kind,
  has,
  read,
  save,
  remove,
  children,
}: {
  /** `tracks/<id>` or `artists/<id>`. */
  folder: string;
  types: Readonly<Record<string, string>>;
  /** What the file is, for the buttons and the question: "recording", "picture", "cover". */
  kind: string;
  has: boolean;
  read?: (file: File) => Promise<T>;
  save: (path: string, read: T | undefined) => Promise<string | null>;
  remove?: () => Promise<string | null>;
  /** What is there now: a player, a picture. */
  children?: ReactNode;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [sending, setSending] = useState(false);
  const [asking, setAsking] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [removing, startRemoving] = useTransition();

  const send = async (file: File | undefined) => {
    if (!file) return;
    setWhy(null);
    const t = typed(file, types);
    if (!t) return setWhy(`Not a ${kind} this can take: ${Object.values(types).join(", ")}.`);
    if (file.size > MUSIC_LARGEST) return setWhy("At most 50 MB.");
    let got: T | undefined;
    setSending(true);
    if (read) {
      try {
        got = await read(file);
      } catch {
        setSending(false);
        return setWhy(`This ${kind} could not be read.`);
      }
    }
    const path = `${folder}/${crypto.randomUUID()}.${t.ext}`;
    const { error } = await browserAuth()
      .storage.from(MUSIC_BUCKET)
      .upload(path, file, { contentType: t.type, cacheControl: "31536000", upsert: false });
    if (error) {
      setSending(false);
      return setWhy("Not sent. Try again.");
    }
    const failed = await tried(save(path, got));
    setSending(false);
    if (failed) return setWhy(failed);
    router.refresh();
  };

  const busy = sending || removing;
  return (
    <VStack spacing="sm" alignment="leading">
      {children}
      <EditOnly>
        <HStack spacing="sm" wrap>
          <Button disabled={busy} onClick={() => input.current?.click()}>
            {has ? "Replace" : `Add ${kind}`}
          </Button>
          {has && remove ? (
            <Button
              destructive
              disabled={busy}
              onClick={() => {
                setWhy(null);
                setAsking(true);
              }}
            >
              Remove
            </Button>
          ) : null}
          {sending ? <ThinkingStar /> : null}
        </HStack>
      </EditOnly>
      {remove ? (
        <FieldDialog
          open={asking}
          onClose={() => setAsking(false)}
          title={`Remove ${kind}`}
          destructive
          saveLabel="Remove"
          busy={removing}
          error={asking ? why : null}
          onSave={() =>
            startRemoving(async () => {
              const failed = await tried(remove());
              setWhy(failed);
              if (!failed) {
                setAsking(false);
                router.refresh();
              }
            })
          }
        />
      ) : null}
      <input
        ref={input}
        type="file"
        hidden
        accept={[...Object.keys(types), ...Object.values(types).map((e) => `.${e}`)].join(",")}
        onChange={(e) => {
          void send(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {why && !asking ? <Failure why={why} /> : null}
    </VStack>
  );
}

/** How long a recording runs, in seconds, as this browser reads it. */
export function recordingLength(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const audio = new Audio();
    const url = URL.createObjectURL(file);
    const done = () => URL.revokeObjectURL(url);
    audio.preload = "metadata";
    audio.onloadedmetadata = () => {
      done();
      if (Number.isFinite(audio.duration) && audio.duration > 0) resolve(audio.duration);
      else reject(new Error("no length"));
    };
    audio.onerror = () => {
      done();
      reject(new Error("unreadable"));
    };
    audio.src = url;
  });
}
