"use client";

import { Button, ButtonLink, Card, EmptyState, HStack, Meter, Text, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { tried } from "../../../../../../lib/dashboard/refusals";
import { plural } from "../../../../../../lib/format";
import { shortName } from "../../../../../../lib/quran/recitations";
import { albumHref, DEFAULT_TERMS, offeredTerms, rights } from "../../../../../../lib/studio";
import { FlowPart, type FlowWord, FlowWords, useFlow } from "../../../../_frame/flow";
import { RemoveRecord } from "../../../../_frame/remove-record";
import { RequestEdit } from "../../../../_frame/request-edit";
import { useUnsaved } from "../../../../_frame/unsaved";
import { collectionPage } from "../../../studio/links";
import { recitationHref } from "../../links";
import type { RecitationRead, SuraRead } from "../../reads";
import {
  joinSura,
  type Offer,
  offerToStudio,
  settleStudio,
  takeFromStudio,
} from "./studio-actions";

/** How a sura stands against its file in Studio. */
const wants = (s: SuraRead) =>
  s.held < s.verses ? null : !s.madeOf ? "new" : s.madeOf !== s.heldOf ? "changed" : null;

/** Suras that fail in a row before the rest are left: past that it is not the files. */
const ENOUGH = 3;

/**
 * The recitation's place in Studio, for others to use in what they make. It is there only once
 * someone puts it there, whose voice it is and what allows its use said first. Each whole sura is
 * then joined into one file, and made again at the same address where its verses have changed.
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
  const [at, setAt] = useState<{ done: number; of: number; sura: number } | null>(null);
  const stopped = useRef(false);
  useUnsaved(at !== null);
  useEffect(
    () => () => {
      stopped.current = true;
    },
    [],
  );

  const fresh = r.suras.filter((s) => wants(s) === "new");
  const changed = r.suras.filter((s) => wants(s) === "changed");
  const there = r.suras.filter((s) => s.madeOf);
  // In Studio still, though verses of it have since been removed here.
  const short = there.filter((s) => s.held < s.verses);

  const join = async (suras: readonly SuraRead[]) => {
    stopped.current = false;
    const failed: string[] = [];
    let row = 0;
    let done = 0;
    for (const s of suras) {
      if (stopped.current || row >= ENOUGH) break;
      setAt({ done, of: suras.length, sura: s.number });
      const why = await tried(joinSura(r.id, s.number));
      if (why) {
        failed.push(why);
        row += 1;
      } else {
        done += 1;
        row = 0;
      }
    }
    await settleStudio().catch(() => {});
    setAt(null);
    router.refresh();
    const kept = `${plural(done, "sura is", "suras are")} in Studio.`;
    if (failed.length)
      say(
        `${done ? `${kept} ` : ""}${failed[0]}${failed.length > 1 ? ` And ${failed.length - 1} more.` : ""}`,
        "danger",
      );
    else say(stopped.current ? `Stopped. ${kept}` : kept);
  };

  if (at)
    return (
      <FlowPart title="Studio">
        <Card>
          <VStack spacing="md">
            <HStack spacing="md" className="justify-between">
              <Text font="label" role="status">
                Joining sura {at.sura}, {at.done} of {at.of} done
              </Text>
              <Button
                onClick={() => {
                  stopped.current = true;
                }}
              >
                Stop
              </Button>
            </HStack>
            <Meter label="Suras joined" value={at.done} max={at.of} surface="page" />
            <Text font="caption">Keep this page open. What is done stays if you stop.</Text>
          </VStack>
        </Card>
      </FlowPart>
    );

  if (r.studio) {
    const keeps = editable && r.studio.keeps;
    const waiting = [...fresh, ...changed].sort((a, b) => a.number - b.number);
    const said = [
      there.length === r.suras.length
        ? "Every sura is there."
        : `${plural(there.length, "sura is", "suras are")} there.`,
      changed.length
        ? `${plural(changed.length, "has", "have")} verses changed here since, and update at the same address.`
        : "",
      fresh.length && there.length
        ? `${plural(fresh.length, "more is", "more are")} ready to add.`
        : "",
      short.length
        ? `${plural(short.length, "is", "are")} missing verses here now and will not update until they are back.`
        : "",
      r.studio.mine ? "" : `Kept by ${r.studio.keeper || "no one"}.`,
    ];
    return (
      <FlowPart
        title="Studio"
        action={
          <HStack spacing="sm" wrap>
            {keeps && waiting.length ? (
              <Button variant="primary" onClick={() => void join(waiting)}>
                {there.length && !fresh.length
                  ? `Update ${plural(changed.length, "sura", "suras")}`
                  : changed.length
                    ? `Add and update ${plural(waiting.length, "sura", "suras")}`
                    : `Add ${plural(fresh.length, "sura", "suras")}`}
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
        <FlowWords parts={[said.filter(Boolean).join(" ")]} />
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
    if (await run(offerToStudio(r.id, offer))) await join(fresh);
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
