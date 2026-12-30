"use client";

import { Button, ButtonLink, DownloadGlyph, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { FileHeard, FileWhole } from "../../../../components/studio/file-whole";
import { StudioPicture } from "../../../../components/studio/studio-picture";
import { justMade } from "../../../../lib/dashboard/coded";
import {
  accept,
  fileHref,
  isAudio,
  isVideo,
  type State,
  saveHref,
  sizeOf,
  type TeamFile,
} from "../../../../lib/studio";
import {
  Flow,
  FlowBody,
  FlowHead,
  FlowName,
  FlowProse,
  FlowStanding,
  UNLISTED_SAYS,
  useFlow,
} from "../../_frame/flow";
import { PublicPage } from "../../_frame/public-page";
import { useUnsaved } from "../../_frame/unsaved";
import { recitationHref } from "../quran/links";
import { finishFile, removeFiles, saveFiles } from "./actions";
import { FeatureStanding } from "./feature";
import { Filed, useSentence } from "./filed";
import { type FeaturedAt, gapsOf } from "./filing";
import { collectionPage, wayTo } from "./links";
import type { Said } from "./reads";
import { capture, replaceStill, useStills } from "./stills";
import { Suggest, SuggestedDetails, useSuggestions } from "./suggestions";
import { transfer } from "./transfer";
import { Yours } from "./yours";

/** One file, seen or heard, and all that is said of it as one block: a sentence, words and tags. */
export function FilePage({ may, ...props }: FileProps & { may: boolean }) {
  return (
    <Yours may={may} part={props.file.title}>
      <Flow>
        <Page {...props} />
      </Flow>
    </Yours>
  );
}

interface FileProps {
  file: TeamFile;
  featured: FeaturedAt | null;
  said: Said;
  account: string;
}

const STANDINGS = [
  { value: "review", label: "Live", says: "Anyone can use it", live: true },
  { value: "draft", label: "Unlisted", says: UNLISTED_SAYS },
] as const;

const DESCRIBE = "What it shows, and what someone should know before using it";

function Page({ file, featured, said, account }: FileProps) {
  const { editable, need, run, say } = useFlow();
  const router = useRouter();
  const player = useRef<HTMLVideoElement>(null);
  const [savingStill, setSavingStill] = useState(false);
  const chooseFrame = async () => {
    const video = player.current;
    if (!video || savingStill) return;
    setSavingStill(true);
    try {
      const still = await capture(video);
      if (!still) return say("Play or scrub to a frame first.", "danger");
      const { videoWidth, videoHeight } = video;
      const save = async (blob: Blob) => {
        const why = await replaceStill(file.id, videoWidth, videoHeight, blob);
        if (!why) router.refresh();
        return why;
      };
      const previous = file.poster
        ? await fetch(file.poster)
            .then((r) => (r.ok ? r.blob() : null))
            .catch(() => null)
        : null;
      await run(save(still), "Thumbnail saved", previous ? () => save(previous) : undefined);
    } catch {
      say("Could not use this frame. Try another.", "danger");
    } finally {
      setSavingStill(false);
    }
  };
  const all = [file];
  const collection = said.collections.find((c) => c.id === file.album);
  const above = useMemo(() => wayTo(collection), [collection]);
  const parts = useSentence(all, said);
  const from = useSuggestions(all);
  useStills(all, editable);

  const describe = (description: string) => saveFiles([{ id: file.id, patch: { description } }]);
  const stand = (state: State, words: string) => {
    const was = file.state;
    void run(saveFiles([{ id: file.id, patch: { state } }]), words, () =>
      saveFiles([{ id: file.id, patch: { state: was } }]),
    );
  };
  const makeLive = () => {
    // What it still needs is opened where it is said.
    const [gap] = gapsOf(file);
    if (gap) need(gap);
    else stand("review", `${file.title} is live`);
  };
  // A recitation's sura is in Studio as its recitation says, never by itself.
  const standing = file.recitation ? (
    <ButtonLink size="large" href={recitationHref(file.recitation)}>
      Manage on recitation
    </ButtonLink>
  ) : (
    <FlowStanding
      value={file.state}
      choices={file.mime ? STANDINGS : STANDINGS.filter((c) => c.value === "draft")}
      choose={(state) =>
        state === "review" ? makeLive() : stand("draft", `${file.title} is unlisted`)
      }
      remove={{
        label: "Delete file",
        note: `${file.title} and everything said of it are deleted, and links to it stop working. This cannot be undone.`,
        // A live file is unlisted before it can go.
        remove: async () =>
          (file.state === "review"
            ? await saveFiles([{ id: file.id, patch: { state: "draft" } }])
            : null) ?? removeFiles([file.id]),
        onRemoved: () =>
          router.push(collectionPage(collection ?? justMade(file.album)), { scroll: false }),
      }}
    />
  );
  // Offered up front only while what people find it by is empty, and otherwise among the details.
  const bare = !file.kind || !file.description || !file.subjects.length;
  const suggest =
    editable && file.mime ? (
      <VStack spacing="md" className="empty:hidden">
        <Suggest from={from} />
        <SuggestedDetails file={file} from={from} />
      </VStack>
    ) : null;
  const shown = /^(image|video)\//.test(file.mime ?? "") && file.src;
  return (
    <FlowBody>
      <FlowHead
        wide={!!shown}
        picture={
          shown ? (
            <FileWhole file={file} videoRef={editable ? player : null} />
          ) : (
            <VStack spacing="md" data-heard={isAudio(file) || undefined}>
              <StudioPicture file={file} />
              {file.src && isAudio(file) ? <FileHeard file={file} src={file.src} /> : null}
            </VStack>
          )
        }
        name={
          <FlowName
            label="Name"
            value={file.title}
            above={above}
            save={(title) => saveFiles([{ id: file.id, patch: { title: title.slice(0, 200) } }])}
          />
        }
        parts={parts}
        acts={
          file.mime ? (
            <>
              {standing}
              {file.state === "review" ? (
                <FeatureStanding id={file.id} title={file.title} featured={featured} />
              ) : null}
              {editable && file.src && isVideo(file) ? (
                <Button size="large" disabled={savingStill} onClick={() => void chooseFrame()}>
                  {savingStill ? "Saving thumbnail" : "Use frame as thumbnail"}
                </Button>
              ) : null}
              {file.src ? (
                <ButtonLink size="large" href={saveHref(file) ?? ""} download={file.filename}>
                  <DownloadGlyph aria-hidden />
                  Download, {sizeOf(file.bytes)}
                </ButtonLink>
              ) : null}
              {file.state === "review" ? (
                // A row of its own beneath what is done to the file, as it only leads to it.
                <div className="basis-full">
                  <PublicPage size="large" href={fileHref(file)} label="Open in Studio" />
                </div>
              ) : null}
            </>
          ) : editable ? (
            <>
              {file.recitation ? null : <Resume file={file} account={account} />}
              {standing}
            </>
          ) : null
        }
        details={
          <>
            {bare ? suggest : null}
            {from.of(file).description ? null : (
              <FlowProse
                label="Description"
                value={file.description}
                placeholder={DESCRIBE}
                save={describe}
              />
            )}
            <Filed all={all} said={said} lead={bare ? null : suggest} />
          </>
        }
      />
    </FlowBody>
  );
}

/** The rest of a file whose upload stopped: the same file chosen again goes on from there. */
function Resume({ file, account }: { file: TeamFile; account: string }) {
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
      await transfer(brought, account, { id: file.id }, setDone);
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
