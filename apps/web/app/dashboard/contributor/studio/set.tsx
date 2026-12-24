"use client";

import { Button, focusRing, Grid, HStack, LinkElement, Text, VStack } from "@ws/ui";
import { useEffect } from "react";
import { StudioPicture } from "../../../../components/studio/studio-picture";
import type { TeamFile } from "../../../../lib/studio";
import { tagKeys } from "../../../../lib/studio";
import { Flow, FlowBody, FlowPart, FlowPlay, FlowWords, namesOf, useFlow } from "../../_frame/flow";
import { useDashboardPath } from "../../_frame/frame";
import { useRecordCrumb } from "../../_frame/tool-panel";
import { Filed, useFiling, useSentence } from "./filed";
import { byChapter, readiness } from "./filing";
import { filePage } from "./links";
import type { Said } from "./reads";
import { SuggestActs, SuggestedTags, type Suggestions, useSuggestions } from "./suggestions";

/**
 * Several files set at once: one sentence and one filing said of them all, then each with its own
 * tags, those suggested kept together with one press.
 */
export function SetPage(props: { files: TeamFile[]; said: Said; chapters: string[] }) {
  return (
    <Flow>
      <Together {...props} />
    </Flow>
  );
}

function Together({
  files,
  said,
  chapters,
}: {
  files: TeamFile[];
  said: Said;
  /** The titles of the chapters, for an album numbered as they are. */
  chapters: string[];
}) {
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
  const named = files.every((a) => a.album) ? byChapter(files, chapters) : [];
  const drafts = files.filter((a) => a.state === "draft");

  const makeLive = async () => {
    const { ready, ask, wants } = readiness(drafts);
    if (!ready.length && ask) return need(ask);
    const rest = drafts.length - ready.length;
    if (!ready.length) return say(`Each still needs ${namesOf(wants)}.`);
    const why = await file(
      ready.map((a) => ({ id: a.id, patch: { state: "review" } })),
      `${ready.length} live${rest ? `. ${rest} still ${rest === 1 ? "needs" : "need"} ${namesOf(wants)}` : ""}`,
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
        {editable && (drafts.length || named.length) ? (
          <HStack spacing="sm" wrap>
            {drafts.length ? (
              <Button
                size="large"
                variant={from.count ? "bordered" : "primary"}
                onClick={() => void makeLive()}
              >
                Make live
              </Button>
            ) : null}
            {named.length ? (
              <Button size="large" onClick={() => void file(named, "Named by chapter")}>
                Name by chapter
              </Button>
            ) : null}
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
function Each({ file, from }: { file: TeamFile; from: Suggestions }) {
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
          <StudioPicture file={file} />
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
