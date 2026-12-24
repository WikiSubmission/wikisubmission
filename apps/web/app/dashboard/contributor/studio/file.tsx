"use client";

import { Button, ButtonLink, Card, clock, DownloadGlyph, PlayButton, Text, Waveform } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Flow,
  FlowBody,
  FlowHead,
  FlowName,
  FlowText,
  useFlow,
  useRecording,
} from "../../_frame/flow";
import { useUnsaved } from "../../_frame/unsaved";
import { finishFile, saveFiles } from "./actions";
import { Filed, useSentence, useTagWord } from "./filed";
import { FACTS, gapsOf } from "./filing";
import { FilePicture } from "./picture";
import type { Said, StudioFile } from "./reads";
import { accept, type State } from "./studio";
import { SuggestActs, SuggestedTags, useSuggestions } from "./suggestions";
import { transfer } from "./transfer";

/** One file: what it is, seen or heard, said in a sentence, and what it is filed under. */
export function FilePage(props: { file: StudioFile; said: Said; account: string }) {
  return (
    <Flow>
      <Page {...props} />
    </Flow>
  );
}

const DESCRIBE = "What it shows, and what someone should know before using it";

const sizeOf = (bytes: number) =>
  bytes >= 1e9
    ? `${(bytes / 1e9).toFixed(1)} GB`
    : bytes >= 1e6
      ? `${Math.round(bytes / 1e6)} MB`
      : `${Math.max(1, Math.round(bytes / 1e3))} KB`;

function Page({ file, said, account }: { file: StudioFile; said: Said; account: string }) {
  const { editable, need, run, ask } = useFlow();
  const all = [file];
  const parts = useSentence(all, said);
  const tagWord = useTagWord(all);
  const from = useSuggestions(all);

  const describe = (description: string) => saveFiles([{ id: file.id, patch: { description } }]);
  const stand = (state: State, words: string) => {
    const was = file.state;
    void run(saveFiles([{ id: file.id, patch: { state } }]), words, () =>
      saveFiles([{ id: file.id, patch: { state: was } }]),
    );
  };
  const markReady = () => {
    const [gap] = gapsOf(file);
    if (!gap) return stand("review", `${file.title} is marked ready`);
    // What it still needs is opened where it is said.
    if (FACTS.some((f) => f === gap)) need(gap);
    else if (gap === "subjects") ask(tagWord("subjects"));
    else
      ask({ key: "description", text: "Description", ask: { prompt: DESCRIBE }, save: describe });
  };
  const shown = /^(image|video)\//.test(file.mime ?? "") && file.src;
  return (
    <FlowBody>
      <FlowHead
        wide={!!shown}
        picture={shown ? <Whole file={file} /> : <FilePicture file={file} />}
        name={
          <FlowName
            label="Name"
            value={file.title}
            save={(title) => saveFiles([{ id: file.id, patch: { title: title.slice(0, 200) } }])}
          />
        }
        parts={parts}
        acts={
          file.mime ? (
            <>
              {!editable ? null : file.state === "draft" ? (
                <Button
                  size="large"
                  // One act leads at a time: tags waiting to be kept come first.
                  variant={from.count ? "bordered" : "primary"}
                  onClick={markReady}
                >
                  Mark ready
                </Button>
              ) : (
                <Button size="large" onClick={() => stand("draft", "It is a draft again")}>
                  {file.state === "review" ? "Back to draft" : "Bring back"}
                </Button>
              )}
              {file.src ? (
                <ButtonLink
                  size="large"
                  href={`${file.src}&download=${encodeURIComponent(file.filename)}`}
                  download={file.filename}
                >
                  <DownloadGlyph aria-hidden />
                  Download, {sizeOf(file.bytes)}
                </ButtonLink>
              ) : null}
              {editable && file.state !== "archived" ? (
                <Button
                  size="large"
                  destructive
                  onClick={() => stand("archived", `${file.title} is put away`)}
                >
                  Put away
                </Button>
              ) : null}
            </>
          ) : editable ? (
            <Resume file={file} account={account} />
          ) : null
        }
      />
      {file.src && file.mime?.startsWith("audio/") ? <Heard file={file} src={file.src} /> : null}
      <FlowText
        title="Description"
        value={file.description}
        placeholder={DESCRIBE}
        save={describe}
      />
      <Filed
        all={all}
        said={said}
        action={editable && file.mime ? <SuggestActs from={from} /> : null}
      >
        <SuggestedTags file={file} from={from} />
      </Filed>
    </FlowBody>
  );
}

/** The picture or the clip itself, uncropped. */
function Whole({ file }: { file: StudioFile }) {
  if (!file.src) return null;
  return file.mime?.startsWith("video/") ? (
    // biome-ignore lint/a11y/useMediaCaption: footage before it is used has no captions of its own
    <video
      controls
      playsInline
      preload="metadata"
      aria-label={file.title}
      className="rounded-card bg-fill"
      src={file.src}
    />
  ) : (
    // biome-ignore lint/performance/noImgElement: a private original stays out of the image cache
    <img className="rounded-card" src={file.src} alt={file.title} />
  );
}

/** A recording heard from any place in it. */
function Heard({ file, src }: { file: StudioFile; src: string }) {
  const { on, at, toggle, seek } = useRecording({ id: file.id, src });
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const audio = new Audio();
    audio.preload = "metadata";
    audio.onloadedmetadata = () => Number.isFinite(audio.duration) && setSeconds(audio.duration);
    audio.src = src;
    return () => {
      audio.onloadedmetadata = null;
      audio.removeAttribute("src");
    };
  }, [src]);
  return (
    <Card>
      <div className="flex min-w-0 items-center gap-md">
        <PlayButton playing={on} onClick={toggle} label={file.title} size="large" variant="ink" />
        <Waveform
          peaks={[]}
          duration={seconds}
          at={at}
          onSeek={seconds ? seek : undefined}
          label={`Position in ${file.title}`}
          size="small"
          className="flex-1"
        />
        <Text as="span" font="subhead" color="tertiary" className="shrink-0 tabular-nums">
          {seconds ? clock(at || seconds) : ""}
        </Text>
      </div>
    </Card>
  );
}

/** The rest of a file whose upload stopped: the same file chosen again goes on from there. */
function Resume({ file, account }: { file: StudioFile; account: string }) {
  const { say, run } = useFlow();
  const router = useRouter();
  const field = useRef<HTMLInputElement>(null);
  const [done, setDone] = useState<number | null>(null);
  useUnsaved(done !== null);
  const bring = async (brought: File) => {
    if (brought.name !== file.filename || brought.size !== file.bytes)
      return say(`Choose ${file.filename} again.`, "danger");
    setDone(0);
    try {
      await transfer(brought, account, file.id, setDone);
      router.refresh();
    } catch (error) {
      say(error instanceof Error ? error.message : "Not sent.", "danger");
    }
    setDone(null);
  };
  return (
    <>
      {file.uploaded_by === account ? (
        <Button
          size="large"
          variant="primary"
          disabled={done !== null}
          onClick={() => field.current?.click()}
        >
          {done === null ? "Finish upload" : `Sending, ${done}%`}
        </Button>
      ) : null}
      <Button
        size="large"
        disabled={done !== null}
        onClick={() => void run(finishFile(file.id), "It is all here")}
      >
        Check again
      </Button>
      <input
        ref={field}
        type="file"
        hidden
        accept={accept}
        onChange={(e) => {
          const brought = e.target.files?.[0];
          e.target.value = "";
          if (brought) void bring(brought);
        }}
      />
    </>
  );
}
