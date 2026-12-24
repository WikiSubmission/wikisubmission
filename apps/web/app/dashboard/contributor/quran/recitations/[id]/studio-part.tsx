"use client";

import { Button, ButtonLink, EmptyState, HStack, Text, ThinkingStar, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { plural } from "../../../../../../lib/format";
import { shortName } from "../../../../../../lib/quran/recitations";
import { albumHref, DEFAULT_TERMS, offeredTerms, rights } from "../../../../../../lib/studio";
import { FlowPart, type FlowWord, FlowWords, useFlow } from "../../../../_frame/flow";
import { Poll } from "../../../../_frame/poll";
import { RemoveRecord } from "../../../../_frame/remove-record";
import { RequestEdit } from "../../../../_frame/request-edit";
import { collectionPage } from "../../../studio/links";
import { recitationHref } from "../../links";
import type { RecitationRead, SuraRead } from "../../reads";
import { keepUp, type Offer, offerToStudio, takeFromStudio } from "./studio-actions";

/** How a sura stands against its file in Studio. */
const wants = (s: SuraRead) =>
  s.held < s.verses ? null : !s.madeOf ? "new" : s.madeOf !== s.heldOf ? "changed" : null;

/** Suras that fail in a row before a run stops, as `keep-up.ts` counts them. */
const STOPPED_AT = 3;

/**
 * The recitation's place in Studio, for others to use in what they make. It is there only once
 * someone puts it there, whose voice it is and what allows its use said first. Each whole sura is
 * then one file, joined on the server, which follows its verses at the same address: a page left open
 * shows it happen, and one closed changes nothing.
 */
export function InStudio({
  recitation: r,
  may,
  asked,
}: {
  recitation: RecitationRead;
  may: boolean;
  asked: boolean;
}) {
  const { editable, run, need, say } = useFlow();
  const router = useRouter();
  const name = shortName(r);
  const [offer, setOffer] = useState<Offer>({
    origin: "",
    credit: "",
    rights: "",
    terms: DEFAULT_TERMS,
    label: false,
  });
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
    const keeps = editable && r.studio.keeps;
    const now = behind.find((s) => s.number === follows?.now)?.number;
    const said = [
      there.length === r.suras.length
        ? `All ${r.suras.length} suras are there.`
        : `${there.length} of ${r.suras.length} suras are there.`,
      now
        ? `Making sura ${now}${behind.length > 1 ? `, with ${behind.length - 1} to follow` : ""}.`
        : behind.length
          ? stopped
            ? `${plural(behind.length, "more waits", "more wait")} to be made.`
            : `${plural(behind.length, "sura", "suras")} will be made from the verses here now.`
          : "Change a verse here and its sura follows, at the same address.",
      short.length
        ? `${plural(short.length, "is", "are")} missing verses here now and will not change until they are back.`
        : "",
      r.studio.mine ? "" : `Kept by ${r.studio.keeper || "no one"}.`,
    ];
    return (
      <FlowPart
        title="Studio"
        action={
          <HStack spacing="sm" alignment="center" wrap>
            {waiting ? <ThinkingStar label="Making suras" /> : null}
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
            <ButtonLink href={collectionPage(r.studio.id)}>Edit in Studio</ButtonLink>
            {there.length ? (
              <ButtonLink href={albumHref(r.studio.id)} target="_blank" rel="noreferrer">
                Public page
              </ButtonLink>
            ) : null}
            {keeps ? (
              <RemoveRecord
                label="Remove from Studio"
                confirm="Remove"
                note={`Its files in Studio are deleted and links to them stop working. ${name}'s recitation stays as it is here.`}
                remove={() => takeFromStudio(r.id)}
                back={recitationHref(r.id)}
              />
            ) : null}
          </HStack>
        }
      >
        <Poll live={waiting} />
        <VStack spacing="xs">
          <FlowWords parts={[said.filter(Boolean).join(" ")]} />
          {failed.map((f) => (
            <Text key={f.sura} font="subhead" color="danger">
              {f.why}
            </Text>
          ))}
        </VStack>
      </FlowPart>
    );
  }

  if (!editable) return null;
  if (!may)
    return (
      <FlowPart
        title="Studio"
        action={<RequestEdit concern="studio" scope="" what="Studio" asked={asked} />}
      >
        <FlowWords parts={["Someone who edits Studio too can add this recitation to it."]} />
      </FlowPart>
    );

  const ai = offer.origin === "generated";
  const local = (patch: Partial<Offer>) => {
    setOffer((o) => ({ ...o, ...patch }));
    return Promise.resolve(null);
  };
  const words: Array<string | FlowWord> = [
    "It would be there as ",
    {
      key: "voice",
      text: ai ? "an AI voice" : offer.origin ? "a person's voice" : "whose voice",
      missing: !offer.origin,
      value: offer.origin,
      choices: [
        { value: "captured", label: "A person's voice" },
        { value: "generated", label: "An AI voice" },
      ],
      // What follows from it is said for it, and can be said otherwise.
      save: (origin) =>
        local({
          origin,
          credit: origin === "generated" ? "WikiSubmission" : r.name,
          rights: origin === "generated" ? "original" : "",
        }),
    },
    ...(ai
      ? [
          ", ",
          {
            key: "label",
            text: offer.label ? "with the AI label" : "without the AI label",
            value: offer.label ? "with" : "without",
            choices: [
              { value: "without", label: "No AI label" },
              { value: "with", label: "AI label" },
            ],
            save: (v: string) => local({ label: v === "with" }),
          },
        ]
      : []),
    ...(offer.origin
      ? [
          ", credited to ",
          {
            key: "credit",
            text: offer.credit,
            ask: { prompt: "Who should it be credited to?", value: offer.credit },
            save: (credit: string) =>
              credit.trim()
                ? local({ credit: credit.trim() })
                : Promise.resolve("Say whom to credit."),
          },
          ". ",
          {
            key: "rights",
            text: offer.rights ? (rights[offer.rights] ?? "") : "What allows its use",
            missing: !offer.rights,
            value: offer.rights,
            choices: Object.entries(rights).map(([value, label]) => ({ value, label })),
            save: (v: string) => local({ rights: v }),
          },
          ", ",
          {
            key: "terms",
            text: `${offer.terms[0]?.toLowerCase()}${offer.terms.slice(1)}`,
            value: offer.terms,
            choices: offeredTerms.map((t) => ({ value: t, label: t })),
            save: (terms: string) => local({ terms }),
          },
        ]
      : []),
    ".",
  ];
  const add = async () => {
    if (!offer.origin) return need("voice");
    if (!offer.rights) return need("rights");
    if (!(await run(offerToStudio(r.id, offer)))) return;
    await keepUp(r.id, true).catch(() => {});
    router.refresh();
  };
  return (
    <FlowPart title="Studio">
      {fresh.length ? (
        <VStack spacing="md" alignment="leading">
          <FlowWords parts={words} />
          <Button onClick={() => void add()}>
            {fresh.length < r.suras.length
              ? `Add ${plural(fresh.length, "sura", "suras")} to Studio`
              : "Add to Studio"}
          </Button>
        </VStack>
      ) : (
        <EmptyState>It can be added to Studio once a sura has every verse.</EmptyState>
      )}
    </FlowPart>
  );
}
