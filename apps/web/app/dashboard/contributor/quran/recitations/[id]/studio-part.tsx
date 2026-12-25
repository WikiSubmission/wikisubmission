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
import { useEffect, useRef, useState } from "react";
import { count, plural } from "../../../../../../lib/format";
import { albumHref } from "../../../../../../lib/studio";
import { FlowPart, FlowRow, FlowRows, FlowWords, useFlow } from "../../../../_frame/flow";
import { Poll } from "../../../../_frame/poll";
import { RequestEdit } from "../../../../_frame/request-edit";
import { collectionPage } from "../../../studio/links";
import { Letters } from "../../letters";
import { recitationSuraHref } from "../../links";
import type { RecitationRead, SuraRead } from "../../reads";
import type { Following } from "../keep-up";
import { keepUp } from "./studio-actions";
import { putVerse } from "./verse-storage";

/** How a sura stands against its file in Studio. */
const wants = (s: SuraRead) =>
  s.held < s.verses ? null : !s.madeOf ? "new" : s.madeOf !== s.heldOf ? "changed" : null;

/** Suras that fail in a row before a run stops, as `keep-up.ts` counts them. */
const STOPPED_AT = 3;

type Failed = Following["failed"][number];

/** How many of a sura's files to replace are named; the rest are named once these are. */
const NAMED = 2;

/** What of a sura is to be put right: its files by their verses, or the sura itself. */
function subject({ sura, verses }: Failed): string {
  if (!verses.length) return `Sura ${sura}`;
  if (verses.length === 1)
    return verses[0] === 0 ? `${sura}:0, its opening` : `${sura}:${verses[0]}`;
  const named = verses.slice(0, NAMED).map((v) => `${sura}:${v}`);
  const more = verses.length - named.length;
  return more ? `${named.join(", ")} and ${count(more)} more` : named.join(" and ");
}

/**
 * The suras that could not be joined, a row each that says which file is to blame and how, and
 * opens the sura. One file alone is replaced from its row, and the sura is then joined by itself;
 * Try again is there only where the files are not to blame.
 */
function Unjoined({ recitation: r, failed }: { recitation: RecitationRead; failed: Failed[] }) {
  const { editable, run, say } = useFlow();
  const router = useRouter();
  const chooser = useRef<HTMLInputElement>(null);
  const target = useRef<{ sura: number; verse: number } | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const follow = async (again: boolean) => {
    const why = await keepUp(r.id, again).catch(() => null);
    if (why) say(why, "danger");
    router.refresh();
  };
  const send = async (file: File | undefined) => {
    const at = target.current;
    if (!file || !at) return;
    const key = `${at.sura}:${at.verse}`;
    setBusy(at.sura);
    const kept = await run(
      putVerse(r.id, at.sura, at.verse, file).then((why) => (why ? `${key}. ${why}` : null)),
      `${key} is in`,
    );
    setBusy(null);
    if (kept) await follow(false);
  };
  return (
    <VStack spacing="xs">
      <HStack spacing="sm" alignment="center" className="justify-between">
        <Text font="subhead" color="secondary">
          {`${plural(failed.length, "sura", "suras")} could not be joined.`}
        </Text>
        {editable && failed.some((f) => !f.verses.length) ? (
          <Button size="small" onClick={() => void follow(true)}>
            Try again
          </Button>
        ) : null}
      </HStack>
      <FlowRows>
        {failed.map((f) => {
          const [verse, ...others] = f.verses;
          return (
            <FlowRow
              key={f.sura}
              href={recitationSuraHref(r.id, f.sura)}
              picture={<Letters>{f.sura}</Letters>}
              title={subject(f)}
              note={f.why}
              actions={
                editable && verse !== undefined && !others.length ? (
                  <Button
                    size="small"
                    disabled={busy !== null}
                    aria-label={`Replace the file for ${f.sura}:${verse}`}
                    onClick={() => {
                      target.current = { sura: f.sura, verse };
                      chooser.current?.click();
                    }}
                  >
                    {busy === f.sura ? "Adding" : "Replace"}
                  </Button>
                ) : null
              }
            />
          );
        })}
      </FlowRows>
      <input
        ref={chooser}
        type="file"
        hidden
        accept="audio/mpeg,.mp3"
        onChange={(e) => {
          void send(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </VStack>
  );
}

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
  const { editable } = useFlow();
  const fresh = r.suras.filter((s) => wants(s) === "new");
  const changed = r.suras.filter((s) => wants(s) === "changed");
  const there = r.suras.filter((s) => s.madeOf);
  // In Studio still, though verses of it have since been removed here.
  const short = there.filter((s) => s.held < s.verses);
  const follows = r.studio?.following;
  // One whose files have changed since is waiting again, not failed.
  const failed = (follows?.failed ?? []).filter((f) =>
    r.suras.some((s) => s.number === f.sura && s.heldOf === f.of),
  );
  // A sura that could not be made waits for a verse to change, or to be tried again.
  const behind = [...changed, ...(r.studio?.keeps ? fresh : [])].filter(
    (s) => !failed.some((f) => f.sura === s.number),
  );
  // Several failing in a row ends a run, and the rest wait for someone to try again.
  const stopped = !follows?.on && failed.filter((f) => !f.verses.length).length >= STOPPED_AT;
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
        <VStack spacing="md">
          <FlowRows>
            <FlowRow
              href={collectionPage(r.studio.id)}
              picture={<Artwork src={picture} seed={r.id} />}
              title={r.studio.title}
              note={note.filter(Boolean).join(", ")}
              actions={
                <HStack spacing="xs" alignment="center">
                  {waiting ? <ThinkingStar label="Joining verses" /> : null}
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
          {failed.length ? <Unjoined recitation={r} failed={failed} /> : null}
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
