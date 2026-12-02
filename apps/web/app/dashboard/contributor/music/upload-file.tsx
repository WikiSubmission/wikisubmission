"use client";

import { Button, HStack, Text, TextButton, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { type ReactNode, useRef, useState } from "react";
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
 * read. The sheet reads again at the end; a refusal is said beneath. With `remove`, the file can be
 * taken away from the record.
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
  /** What the file is, for the buttons: "recording", "picture". */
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
  const [step, setStep] = useState<string | null>(null);
  const [why, setWhy] = useState<string | null>(null);

  const send = async (file: File | undefined) => {
    if (!file) return;
    setWhy(null);
    const t = typed(file, types);
    if (!t) return setWhy(`Not a ${kind} this can take: ${Object.values(types).join(", ")}.`);
    if (file.size > MUSIC_LARGEST) return setWhy("At most 50 MB.");
    let got: T | undefined;
    if (read) {
      setStep("Reading");
      try {
        got = await read(file);
      } catch {
        setStep(null);
        return setWhy(`This ${kind} could not be read.`);
      }
    }
    setStep("Sending");
    const path = `${folder}/${crypto.randomUUID()}.${t.ext}`;
    const { error } = await browserAuth()
      .storage.from(MUSIC_BUCKET)
      .upload(path, file, { contentType: t.type, cacheControl: "31536000", upsert: false });
    if (error) {
      setStep(null);
      return setWhy("Not sent. Try again.");
    }
    setStep("Saving");
    const failed = await tried(save(path, got));
    setStep(null);
    if (failed) return setWhy(failed);
    router.refresh();
  };

  const busy = step !== null;
  return (
    <VStack spacing="sm" alignment="leading">
      {children}
      <EditOnly>
        <HStack spacing="sm" wrap>
          <Button disabled={busy} onClick={() => input.current?.click()}>
            {has ? `Replace the ${kind}` : `Add the ${kind}`}
          </Button>
          {has && remove ? (
            <TextButton
              disabled={busy}
              onClick={async () => {
                setWhy(null);
                const failed = await tried(remove());
                if (failed) setWhy(failed);
                else router.refresh();
              }}
            >
              Remove the {kind}
            </TextButton>
          ) : null}
        </HStack>
      </EditOnly>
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
      {step ? (
        <Text font="caption" role="status">
          {step}…
        </Text>
      ) : why ? (
        <Failure why={why} />
      ) : null}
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
