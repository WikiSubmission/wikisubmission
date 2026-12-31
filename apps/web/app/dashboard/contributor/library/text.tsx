"use client";

import type { Row } from "@ws/db";
import { ButtonLink, ChevronGlyph, clock, Pagination, VStack } from "@ws/ui";
import { useEffect, useMemo, useRef } from "react";
import { libraryLocation } from "../../../../lib/library/labels";
import {
  Flow,
  FlowBody,
  FlowIntro,
  FlowName,
  FlowPart,
  FlowProse,
  FlowRow,
  FlowRows,
  type FlowWord,
} from "../../_frame/flow";
import { RemoveRecord } from "../../_frame/remove-record";
import { Letters } from "../quran/letters";
import { removePart, savePart } from "./actions/works";
import { AddText } from "./controls";
import { partHref, textHref, workHref } from "./links";

type Work = Row<"library_works">;
type Part = Row<"library_text_parts">;

/** A part by its number, the one a quote is added by, and whatever else places it (a page, a time). */
export const partName = (part: Part) => {
  const at = libraryLocation(part);
  const number = `Part ${part.position + 1}`;
  return at === number ? number : `${number}, ${at.toLowerCase()}`;
};

/** Parts of a text, a row each: its number, where it sits and its first words. */
export function PartRows({ work, parts }: { work: Pick<Work, "code">; parts: readonly Part[] }) {
  return (
    <FlowRows>
      {parts.map((p) => (
        <FlowRow
          key={p.id}
          href={partHref(work, p.position)}
          picture={<Letters>{String(p.position + 1)}</Letters>}
          title={libraryLocation(p)}
          note={p.body.slice(0, 200)}
        />
      ))}
    </FlowRows>
  );
}

/** A work's whole text, a page at a time, each part opening on a page of its own. */
export function TextPage({
  work,
  parts,
  page,
  pages,
}: {
  work: Work;
  parts: readonly Part[];
  page: number;
  pages: number;
}) {
  const { title, code } = work;
  const above = useMemo(() => [{ label: title, href: workHref({ code }) }], [title, code]);
  return (
    <Flow>
      <FlowBody name={<FlowName label="Text" value="Text" above={above} />}>
        <FlowPart title="Parts" add={work.domain_ref ? undefined : <AddText work={work} glyph />}>
          <VStack spacing="md">
            <PartRows work={work} parts={parts} />
            {pages > 1 ? (
              <Pagination
                label="Text pages"
                page={page}
                pages={pages}
                previous={page > 1 ? textHref(work, page - 1) : null}
                next={page < pages ? textHref(work, page + 1) : null}
              />
            ) : null}
          </VStack>
        </FlowPart>
      </FlowBody>
    </Flow>
  );
}

interface PartProps {
  work: Work;
  part: Part;
  /** Whether a part follows. */
  more: boolean;
}

/**
 * One part of a work's text: where it sits, and its words, changed where they stand. The parts on
 * either side are a press away, so a text is read and mended in a run.
 */
export function PartPage(props: PartProps) {
  return (
    <Flow>
      <PartOf {...props} />
    </Flow>
  );
}

function PartOf({ work, part, more }: PartProps) {
  const { title, code } = work;
  const above = useMemo(
    () => [
      { label: title, href: workHref({ code }) },
      { label: "Text", href: textHref({ code }) },
    ],
    [title, code],
  );
  const revision = useRef(work.revision);
  useEffect(() => {
    revision.current = work.revision;
  }, [work.revision]);
  const { location_kind, page, start_seconds, end_seconds, speaker, body, position } = part;
  const save = (change: Partial<Pick<Part, "body" | "page" | "start_seconds">>) =>
    savePart(work.id, revision.current, position, {
      body,
      location_kind,
      page,
      start_seconds,
      end_seconds,
      speaker,
      ...change,
    });
  const place: FlowWord | null =
    location_kind === "page"
      ? {
          key: "page",
          text: `Page ${page}`,
          ask: { prompt: "Which page is it on?", value: page ?? "" },
          save: (said) => save({ page: said }),
        }
      : location_kind === "time"
        ? {
            key: "time",
            text: `Starts at ${clock(start_seconds ?? 0)}`,
            ask: { prompt: "When does it start, in seconds?", value: String(start_seconds ?? 0) },
            save: async (said) => {
              const at = Number(said);
              if (!Number.isFinite(at) || at < 0) return "Give the seconds as a number.";
              if (end_seconds !== null && at > end_seconds)
                return `It ends at ${end_seconds} seconds, so it starts before that.`;
              return save({ start_seconds: at });
            },
          }
        : null;
  return (
    <FlowBody
      name={
        <FlowIntro
          name={
            <FlowName
              label="Part"
              value={place ? `Part ${position + 1}` : partName(part)}
              above={above}
            />
          }
          {...(place ? { parts: [place, "."] } : {})}
          acts={
            <>
              {position > 0 ? (
                <ButtonLink size="large" href={partHref(work, position - 1)}>
                  <ChevronGlyph direction="back" aria-hidden />
                  {`Part ${position}`}
                </ButtonLink>
              ) : null}
              {more ? (
                <ButtonLink size="large" href={partHref(work, position + 1)}>
                  {`Part ${position + 2}`}
                  <ChevronGlyph aria-hidden />
                </ButtonLink>
              ) : null}
              <RemoveRecord
                size="large"
                label="Remove part"
                note={`${libraryLocation(part)} will be gone from the text.`}
                remove={() => removePart(work.id, revision.current, position)}
                back={textHref(work)}
              />
            </>
          }
        />
      }
    >
      <FlowProse
        label="Text"
        font="reading"
        value={body}
        save={async (next) =>
          next.trim() ? save({ body: next }) : "Remove the part to leave its words out."
        }
      />
    </FlowBody>
  );
}
