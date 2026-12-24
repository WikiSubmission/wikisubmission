"use client";

import { Button, ButtonLink, DownloadGlyph, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { FileHeard, FileWhole } from "../../../../components/studio/file-whole";
import { StudioPicture } from "../../../../components/studio/studio-picture";
import {
  accept,
  fileHref,
  isAudio,
  type State,
  saveHref,
  sizeOf,
  type TeamFile,
} from "../../../../lib/studio";
import { Flow, FlowBody, FlowHead, FlowName, FlowProse, useFlow } from "../../_frame/flow";
import { PublicPage } from "../../_frame/public-page";
import { RemoveRecord } from "../../_frame/remove-record";
import { useUnsaved } from "../../_frame/unsaved";
import { finishFile, removeFiles, saveFiles } from "./actions";
import { Filed, useSentence } from "./filed";
import { gapsOf } from "./filing";
import { collectionPage, wayTo } from "./links";
import type { Said } from "./reads";
import { SuggestActs, SuggestedDetails, SuggestNote, useSuggestions } from "./suggestions";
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
  said: Said;
  account: string;
}

const DESCRIBE = "What it shows, and what someone should know before using it";

function Page({ file, said, account }: FileProps) {
  const { editable, need, run } = useFlow();
  const all = [file];
  const above = useMemo(
    () => wayTo(said.collections.find((c) => c.id === file.album)),
    [said, file.album],
  );
  const parts = useSentence(all, said);
  const from = useSuggestions(all);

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
  // A live file is taken down before it can go.
  const remove =
    file.state === "review" ? null : (
      <RemoveRecord
        label="Delete file"
        brief="Delete"
        confirm="Delete"
        note={`${file.title} and everything said of it are deleted. This cannot be undone.`}
        remove={() => removeFiles([file.id])}
        back={collectionPage(file.album)}
        size="large"
      />
    );
  const shown = /^(image|video)\//.test(file.mime ?? "") && file.src;
  return (
    <FlowBody>
      <FlowHead
        wide={!!shown}
        picture={
          shown ? (
            <FileWhole file={file} />
          ) : (
            <VStack spacing="md">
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
              {!editable ? null : file.state === "draft" ? (
                <Button
                  size="large"
                  // One act leads at a time: details waiting to be kept come first.
                  variant={from.count ? "bordered" : "primary"}
                  onClick={makeLive}
                >
                  Make live
                </Button>
              ) : (
                <Button
                  size="large"
                  onClick={() =>
                    stand("draft", file.state === "review" ? "Taken down" : "It is a draft again")
                  }
                >
                  {file.state === "review" ? "Take down" : "Bring back"}
                </Button>
              )}
              {editable ? <SuggestActs from={from} size="large" /> : null}
              {file.src ? (
                <ButtonLink size="large" href={saveHref(file) ?? ""} download={file.filename}>
                  <DownloadGlyph aria-hidden />
                  Download, {sizeOf(file.bytes)}
                </ButtonLink>
              ) : null}
              {editable && file.state !== "archived" ? (
                <Button size="large" onClick={() => stand("archived", `${file.title} is put away`)}>
                  Put away
                </Button>
              ) : null}
              {remove}
              {editable ? (
                <div className="basis-full empty:hidden">
                  <SuggestNote from={from} />
                </div>
              ) : null}
              {file.state === "review" ? (
                // A row of its own beneath what is done to the file, as it only leads to it.
                <div className="basis-full">
                  <PublicPage size="large" href={fileHref(file.id)} label="Open in Studio" />
                </div>
              ) : null}
            </>
          ) : editable ? (
            <>
              <Resume file={file} account={account} />
              {remove}
            </>
          ) : null
        }
        details={
          <>
            <SuggestedDetails file={file} from={from} />
            {from.of(file).description ? null : (
              <FlowProse
                label="Description"
                value={file.description}
                placeholder={DESCRIBE}
                save={describe}
              />
            )}
            <Filed all={all} said={said} />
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
