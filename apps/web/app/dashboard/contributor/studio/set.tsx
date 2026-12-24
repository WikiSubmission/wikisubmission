"use client";

import { Button, focusRing, Grid, HStack, LinkElement, Text, VStack } from "@ws/ui";
import { useEffect } from "react";
import { Flow, FlowBody, FlowPart, FlowPlay, FlowWords, namesOf, useFlow } from "../../_frame/flow";
import { useDashboardPath } from "../../_frame/frame";
import { useRecordCrumb } from "../../_frame/tool-panel";
import { Filed, useFiling, useSentence } from "./filed";
import { readiness } from "./filing";
import { filePage } from "./links";
import { FilePicture } from "./picture";
import type { Said, StudioFile } from "./reads";
import { tagKeys } from "./studio";
import { SuggestActs, SuggestedTags, type Suggestions, useSuggestions } from "./suggestions";

/**
 * Several files set at once: one sentence and one filing said of them all, then each with its own
 * tags, those suggested kept together with one press.
 */
export function SetPage(props: { files: StudioFile[]; said: Said }) {
  return (
    <Flow>
      <Together {...props} />
    </Flow>
  );
}

function Together({ files, said }: { files: StudioFile[]; said: Said }) {
  const { editable, need, say } = useFlow();
  const name = `${files.length} files`;
  const crumb = useRecordCrumb();
  const path = useDashboardPath();
  useEffect(() => {
    crumb({ title: name, path });
    return () => crumb(null);
  }, [crumb, name, path]);
  const parts = useSentence(files, said);
  const from = useSuggestions(files);
  const file = useFiling(files);
  const drafts = files.filter((a) => a.state === "draft");

  const markReady = async () => {
    const { ready, ask, wants } = readiness(drafts);
    if (!ready.length && ask) return need(ask);
    const rest = drafts.length - ready.length;
    if (!ready.length) return say(`Each still needs ${namesOf(wants)}.`);
    const why = await file(
      ready.map((a) => ({ id: a.id, patch: { state: "review" } })),
      `${ready.length} marked ready${rest ? `. ${rest} still ${rest === 1 ? "needs" : "need"} ${namesOf(wants)}` : ""}`,
    );
    if (why) say(why, "danger");
  };
  return (
    <FlowBody>
      <VStack as="header" spacing="md">
        <Text as="h1" font="page-title">
          {name}
        </Text>
        <FlowWords parts={parts} />
        {editable && drafts.length ? (
          <HStack spacing="sm" wrap>
            <Button
              size="large"
              variant={from.count ? "bordered" : "primary"}
              onClick={() => void markReady()}
            >
              Mark ready
            </Button>
          </HStack>
        ) : null}
      </VStack>
      <Filed all={files} said={said} />
      <FlowPart title="Each file" action={editable ? <SuggestActs from={from} /> : null}>
        <Grid base={1} cols={2} spacing="lg">
          {files.map((a) => (
            <Each key={a.id} file={a} from={from} />
          ))}
        </Grid>
      </FlowPart>
    </FlowBody>
  );
}

/** One of the files: its picture, which plays it where it is heard, its name and its tags. */
function Each({ file, from }: { file: StudioFile; from: Suggestions }) {
  const held = tagKeys.flatMap((key) => file[key]);
  return (
    <HStack spacing="sm" alignment="top" className="min-w-0">
      <FlowPlay
        large
        title={file.title}
        recording={
          file.src && file.mime?.startsWith("audio/") ? { id: file.id, src: file.src } : null
        }
      >
        <span className="block w-figure-card">
          <FilePicture file={file} />
        </span>
      </FlowPlay>
      <VStack spacing="xs" className="min-w-0 flex-1">
        <LinkElement
          href={filePage(file.id)}
          className={`w-fit max-w-full rounded-control ${focusRing}`}
        >
          <Text as="span" font="label" color="primary" className="wrap-anywhere">
            {file.title}
          </Text>
        </LinkElement>
        {held.length ? (
          <Text font="subhead" color="tertiary">
            {held.join(", ")}
          </Text>
        ) : null}
        <SuggestedTags file={file} from={from} />
      </VStack>
    </HStack>
  );
}
