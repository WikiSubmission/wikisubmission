"use client";

import { useRef } from "react";
import { useFlow } from "../../_frame/flow";
import { accepting, PICTURES, refusal, sendFile } from "./upload";

/** A picture brought from this computer: `choose` opens the files, and `field` stands on the page. */
export function useBringPicture({
  folder,
  bucket,
  said = "The picture is changed",
  save,
  undo,
}: {
  folder: string;
  bucket?: string;
  /** Keeps where it was sent, answering what went wrong. */
  save: (path: string) => Promise<string | null>;
  said?: string;
  /** Puts back the one before. */
  undo?: () => Promise<string | null>;
}) {
  const { run, say } = useFlow();
  const file = useRef<HTMLInputElement>(null);
  const bring = async (brought: File) => {
    const why = refusal(brought, PICTURES);
    if (why) return say(why, "danger");
    await run(
      (async () => {
        const sent = await sendFile(folder, brought, PICTURES, bucket);
        return "error" in sent ? sent.error : save(sent.path);
      })(),
      said,
      undo,
    );
  };
  return {
    choose: () => file.current?.click(),
    field: (
      <input
        ref={file}
        type="file"
        hidden
        accept={accepting(PICTURES)}
        onChange={(e) => {
          const brought = e.target.files?.[0];
          e.target.value = "";
          if (brought) void bring(brought);
        }}
      />
    ),
  };
}
