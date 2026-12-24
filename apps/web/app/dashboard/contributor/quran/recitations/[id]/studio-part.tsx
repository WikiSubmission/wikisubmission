"use client";

import {
  ArrowOutGlyph,
  Artwork,
  Button,
  GlyphLink,
  HStack,
  Text,
  ThinkingStar,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { count, plural } from "../../../../../../lib/format";
import { albumHref } from "../../../../../../lib/studio";
import { FlowPart, FlowRow, FlowRows, FlowWords, useFlow } from "../../../../_frame/flow";
import { Poll } from "../../../../_frame/poll";
import { RequestEdit } from "../../../../_frame/request-edit";
import { collectionPage } from "../../../studio/links";
import type { RecitationRead, SuraRead } from "../../reads";
import { keepUp } from "./studio-actions";

/** How a sura stands against its file in Studio. */
const wants = (s: SuraRead) =>
  s.held < s.verses ? null : !s.madeOf ? "new" : s.madeOf !== s.heldOf ? "changed" : null;

/** Suras that fail in a row before a run stops, as `keep-up.ts` counts them. */
const STOPPED_AT = 3;

/**
 * The recitation's place in Studio, for others to use in what they make. It is there only once
 * someone puts it there, whose voice it is and what allows its use said first. Each whole sura is
 * then one file, joined on the server, which follows its verses at the same address: a page left open
 * shows it happen, and one closed changes nothing. Once there, it is a row that opens its collection.
 */
export function InStudio({
  recitation: r,
  picture,
  may,
  asked,
}: {
  recitation: RecitationRead;
  /** The reciter's picture, which its collection shows. */
  picture: string | null;
  may: boolean;
  asked: boolean;
}) {
  const { editable, say } = useFlow();
  const router = useRouter();
  const fresh = r.suras.filter((s) => wants(s) === "new");
  const changed = r.suras.filter((s) => wants(s) === "changed");
  const there = r.suras.filter((s) => s.madeOf);
  // In Studio still, though verses of it have since been removed here.
  const short = there.filter((s) => s.held < s.verses);
  const follows = r.studio?.following;
  const failed = follows?.failed ?? [];
  // A sura that could not be made waits for a verse to change, or to be tried again.
  const behind = [...changed, ...(r.studio?.keeps ? fresh : [])].filter(
    (s) => !failed.some((f) => f.sura === s.number),
  );
  // Several failing in a row ends a run, and the rest wait for someone to try again.
  const stopped = !follows?.on && failed.length >= STOPPED_AT;
  const waiting = !stopped && behind.length > 0;
  // What a restart or a closed page left behind is taken up by whoever opens this one next.
  const left = editable && !!r.studio && waiting && !follows?.on;
  useEffect(() => {
    if (left) void keepUp(r.id).catch(() => {});
  }, [left, r.id]);

  if (r.studio) {
    const now = behind.find((s) => s.number === follows?.now)?.number;
    const note = [
      there.length === r.suras.length
        ? `All ${r.suras.length} suras`
        : `${there.length} of ${r.suras.length} suras`,
      now
        ? `joining sura ${now}${behind.length > 1 ? `, ${behind.length - 1} to follow` : ""}`
        : behind.length
          ? `${count(behind.length)} to be joined`
          : "",
      r.studio.mine ? "" : `kept by ${r.studio.keeper || "no one"}`,
    ];
    return (
      <FlowPart title="Studio">
        <Poll live={waiting} />
        <VStack spacing="xs">
          <FlowRows>
            <FlowRow
              href={collectionPage(r.studio.id)}
              picture={<Artwork src={picture} seed={r.id} />}
              title={r.studio.title}
              note={note.filter(Boolean).join(", ")}
              actions={
                <HStack spacing="xs" alignment="center">
                  {waiting ? <ThinkingStar label="Joining verses" /> : null}
                  {editable && failed.length ? (
                    <Button
                      onClick={() =>
                        void keepUp(r.id, true).then((why) => {
                          if (why) say(why, "danger");
                          router.refresh();
                        })
                      }
                    >
                      Try again
                    </Button>
                  ) : null}
                  {there.length ? (
                    <GlyphLink
                      as="a"
                      href={albumHref(r.studio)}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="Public page"
                      title="Public page"
                    >
                      <ArrowOutGlyph />
                    </GlyphLink>
                  ) : null}
                </HStack>
              }
            />
          </FlowRows>
          {short.length ? (
            <Text font="subhead" color="secondary">
              {`${plural(short.length, "sura is", "suras are")} missing verses here now, and will not change in Studio until they are back.`}
            </Text>
          ) : null}
          {failed.map((f) => (
            <Text key={f.sura} font="subhead" color="danger">
              {f.why}
            </Text>
          ))}
        </VStack>
      </FlowPart>
    );
  }

  // Whoever may add it does so from the buttons at the head.
  if (!editable || may) return null;
  return (
    <FlowPart title="Studio">
      <FlowWords parts={["Someone who edits Studio too can add this recitation to it."]} />
      <RequestEdit concern="studio" scope="" what="Studio" asked={asked} />
    </FlowPart>
  );
}
