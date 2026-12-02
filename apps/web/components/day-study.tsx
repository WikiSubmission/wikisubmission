import { VStack } from "@ws/ui";
import { Fragment } from "react";
import { type Study, studyFlow } from "../lib/daily";
import { plainState } from "../lib/reader/href";
import { AiText } from "./reader-sheets/ai-text";
import { StudyVerse } from "./study-verse";

/**
 * The day's study as a short read, set as a topic's overview is (`FigureAccount`): the paragraph
 * that places the passage first, where the study has one, then its paragraphs, all at the lead's
 * size, every verse they cite a link into the reader, and each verse the study leans
 * on as the reader's own verse card after the paragraph it follows (`StudyVerse`). The
 * Daily reading's sheet sets it above the readings to go on to; the dashboard's day sheet shows it
 * as written.
 */
export function StudyContent({ study }: { study: Study }) {
  return (
    <VStack spacing="md">
      {study.context ? <AiText text={study.context} state={plainState} font="lead" /> : null}
      {studyFlow(study).map(({ paragraph, quotes }, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a paragraph is its place in the study
        <Fragment key={i}>
          <AiText text={paragraph} state={plainState} font="lead" />
          {quotes.map((q) => (
            <StudyVerse key={q.key} verseKey={q.key} quoted={q.text} />
          ))}
        </Fragment>
      ))}
    </VStack>
  );
}
