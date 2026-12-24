"use client";

import { Artwork } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useMemo, useRef } from "react";
import { count, plural } from "../../../../../../lib/format";
import {
  languageLabel,
  RECITATION_LANGUAGES,
  shortName,
} from "../../../../../../lib/quran/recitations";
import {
  Flow,
  FlowBody,
  FlowHead,
  FlowName,
  FlowPart,
  FlowPlay,
  FlowStanding,
  type FlowWord,
  useFlow,
} from "../../../../_frame/flow";
import type { UploadHandle } from "../../../../_frame/flow/upload-card";
import { PublicPage } from "../../../../_frame/public-page";
import {
  removeRecitation,
  setRecitation,
  setRecitationInProgress,
  setRecitationPublished,
} from "../../actions";
import { recitationSuraHref, recitationsHome } from "../../links";
import type { RecitationRead } from "../../reads";
import { AddVerses } from "./add-verses";
import { RemoveFiles } from "./remove-files";
import { InStudio } from "./studio-part";
import { SuraFiles } from "./sura-files";
import { removeFiles } from "./verse-storage";

interface Props {
  recitation: RecitationRead;
  /** Its first verse, heard from its picture. */
  src: string | null;
  /** Whether the viewer may add to Studio, and whether they have asked to. */
  studio: { may: boolean; asked: boolean };
}

/**
 * One recitation: whose it is, when readers hear it, its files, and its place in Studio. Every
 * change saves as it is made.
 */
export function RecitationPage(props: Props) {
  return (
    <Flow>
      <Page {...props} />
    </Flow>
  );
}

function Page({ recitation: r, src, studio }: Props) {
  const { editable, need, run, say } = useFlow();
  const router = useRouter();
  const upload = useRef<UploadHandle>(null);
  const whole = r.held >= r.verses;
  const language: FlowWord = {
    key: "language",
    text: languageLabel(r.language),
    value: r.language,
    choices: RECITATION_LANGUAGES.map((l) => ({ value: l.id, label: l.label })),
    save: (v) => setRecitation(r.id, "language", v),
  };
  const short: FlowWord = {
    key: "short",
    text: shortName(r),
    ask: { prompt: "What should the player call them? At most 30 letters", value: shortName(r) },
    save: (v) => setRecitation(r.id, "short_name", v === r.name ? "" : v),
  };
  const when: FlowWord = {
    key: "when",
    text: r.in_progress ? "as it is recorded" : "once every verse is in",
    value: r.in_progress ? "growing" : "whole",
    choices: [
      { value: "whole", label: "Once every verse is in" },
      { value: "growing", label: "As it is recorded" },
    ],
    save: (v) => setRecitationInProgress(r.id, v === "growing"),
  };
  const parts = [
    "In ",
    language,
    ", shown to readers as ",
    short,
    // Once every verse is in there is nothing left to wait for.
    ...(whole && !r.in_progress ? [] : [", heard ", when]),
    ". ",
    whole
      ? `All ${count(r.verses)} verses are here.`
      : r.held
        ? `${count(r.held)} of ${count(r.verses)} verses are here.`
        : "No verses are here yet.",
  ];
  const publish = (next: boolean) =>
    void run(
      setRecitationPublished(r.id, next),
      next ? `Readers hear ${shortName(r)}` : `Readers no longer hear ${shortName(r)}`,
      () => setRecitationPublished(r.id, !next),
    );
  const makeLive = () => {
    if (!r.held) {
      say("Add its verses first.");
      return upload.current?.choose();
    }
    if (!whole && !r.in_progress) return need("when");
    publish(true);
  };
  const sources = useMemo(() => (src ? { id: r.id, src } : null), [r.id, src]);
  return (
    <FlowBody>
      <FlowHead
        compact
        picture={
          // A grid of one, so the button that plays it is as wide as the picture's room.
          <div className="grid">
            <FlowPlay title={r.name} recording={sources} large>
              <Artwork seed={r.id} size="fill" glyph={!src} />
            </FlowPlay>
          </div>
        }
        name={
          <FlowName label="Reciter" value={r.name} save={(v) => setRecitation(r.id, "name", v)} />
        }
        parts={parts}
        acts={
          <>
            <FlowStanding
              value={r.published ? "live" : "unlisted"}
              choices={[
                {
                  value: "live",
                  label: "Live",
                  says: "Readers can choose and hear it",
                  live: true,
                },
                { value: "unlisted", label: "Unlisted", says: "Only the team hears it" },
              ]}
              choose={(next) => (next === "live" ? makeLive() : publish(false))}
              remove={{
                label: "Delete recitation",
                note: r.held
                  ? `${r.name} and ${plural(r.held, "file", "files")} are deleted, and readers no longer hear it. This cannot be undone.`
                  : `${r.name} is taken off the list. This cannot be undone.`,
                remove: async () => {
                  if (r.studio) return "Remove it from Studio first.";
                  return (
                    (r.published ? await setRecitationPublished(r.id, false) : null) ??
                    (r.held ? await removeFiles(r.id) : null) ??
                    removeRecitation(r.id)
                  );
                },
                onRemoved: () => router.push(recitationsHome, { scroll: false }),
              }}
            />
            {r.published ? (
              <PublicPage size="large" href="/quran/1" label="Open in the Quran" />
            ) : null}
          </>
        }
      />
      {editable ? <AddVerses ref={upload} reciter={r.id} /> : null}
      <InStudio recitation={r} {...studio} />
      <FlowPart
        title="Suras"
        action={<RemoveFiles reciter={r.id} name={r.name} held={r.held} inStudio={!!r.studio} />}
      >
        <SuraFiles
          suras={r.suras.map((s) => ({
            number: s.number,
            href: recitationSuraHref(r.id, s.number),
            title: s.title,
            verses: s.verses,
            held: s.held,
          }))}
        />
      </FlowPart>
    </FlowBody>
  );
}
