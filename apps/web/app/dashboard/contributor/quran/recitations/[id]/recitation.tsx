"use client";

import { Artwork, Button, PauseGlyph, PlayGlyph } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { count, plural } from "../../../../../../lib/format";
import {
  languageLabel,
  PICTURE_BUCKET,
  RECITATION_LANGUAGES,
  shortName,
} from "../../../../../../lib/quran/recitations";
import {
  Flow,
  FlowBody,
  FlowHead,
  FlowName,
  FlowPart,
  FlowPicture,
  FlowStanding,
  type FlowWord,
  useFlow,
  useRecording,
} from "../../../../_frame/flow";
import type { UploadHandle } from "../../../../_frame/flow/upload-card";
import { PublicPage } from "../../../../_frame/public-page";
import { useBringPicture } from "../../../music/bring-picture";
import {
  removeRecitation,
  setDefaultRecitation,
  setRecitation,
  setRecitationInProgress,
  setRecitationPicture,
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
  picture: string | null;
  /** Its first verse, to hear who it is. */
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

function Page({ recitation: r, picture, src, studio }: Props) {
  const { editable, need, run, say } = useFlow();
  const router = useRouter();
  const upload = useRef<UploadHandle>(null);
  const bring = useBringPicture({
    folder: r.id,
    bucket: PICTURE_BUCKET,
    save: (path) => setRecitationPicture(r.id, path),
  });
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
  const first: FlowWord = {
    key: "first",
    text: r.is_default ? "until they choose another" : "once they choose it",
    value: r.is_default ? "first" : "chosen",
    choices: [
      { value: "first", label: "Until they choose another, the default" },
      { value: "chosen", label: "Once they choose it" },
    ],
    save: (v) =>
      v === "first"
        ? setDefaultRecitation(r.id)
        : Promise.resolve("Make another reciter the default first."),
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
    ...(r.published ? [" Readers hear it ", first, "."] : []),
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
  return (
    <FlowBody>
      <FlowHead
        compact
        picture={
          <FlowPicture
            label={picture ? "Change the picture" : "Add a picture"}
            onPress={() => bring.choose()}
          >
            <Artwork src={picture} seed={r.id} size="fill" />
          </FlowPicture>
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
            {src ? <Hear name={r.name} recording={{ id: r.id, src }} /> : null}
            {picture && editable ? (
              <Button
                size="large"
                onClick={() =>
                  void run(setRecitationPicture(r.id, ""), "The picture is gone", () =>
                    setRecitationPicture(r.id, r.picture_path),
                  )
                }
              >
                Remove picture
              </Button>
            ) : null}
            {r.published ? (
              <PublicPage size="large" href="/quran/1" label="Open in the Quran" />
            ) : null}
          </>
        }
      />
      {bring.field}
      {editable ? <AddVerses ref={upload} reciter={r.id} /> : null}
      <InStudio recitation={r} picture={picture} {...studio} />
      <FlowPart
        title="Suras"
        add={<RemoveFiles reciter={r.id} name={r.name} held={r.held} inStudio={!!r.studio} />}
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

/** Who it is, by its first verse. */
function Hear({ name, recording }: { name: string; recording: { id: string; src: string } }) {
  const { on, toggle } = useRecording(recording);
  return (
    <Button size="large" aria-label={on ? `Pause ${name}` : `Hear ${name}`} onClick={toggle}>
      {on ? <PauseGlyph aria-hidden /> : <PlayGlyph aria-hidden />}
      Hear
    </Button>
  );
}
