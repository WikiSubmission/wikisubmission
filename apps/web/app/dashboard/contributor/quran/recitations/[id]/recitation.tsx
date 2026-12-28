"use client";

import { Artwork, Button, PauseGlyph, PickAdd, PlayGlyph } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { count, plural } from "../../../../../../lib/format";
import {
  languageLabel,
  PICTURE_BUCKET,
  RECITATION_LANGUAGES,
  shortName,
} from "../../../../../../lib/quran/recitations";
import { albumHref } from "../../../../../../lib/studio";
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
import { type Drawn, DrawnPictures } from "../../../music/drawn-pictures";
import {
  removeRecitation,
  removeRecitationPicture,
  setDefaultRecitation,
  setRecitation,
  setRecitationInProgress,
  setRecitationPicture,
  setRecitationPublished,
} from "../../actions";
import { recitationSuraHref, recitationsHome } from "../../links";
import type { RecitationRead } from "../../reads";
import { useStudioPlace } from "../studio-place";
import { AddVerses } from "./add-verses";
import { changeVoice, PortraitSheet } from "./portraits";
import { RemoveFiles } from "./remove-files";
import { InStudio } from "./studio-part";
import { SuraFiles } from "./sura-files";
import { removeFiles } from "./verse-storage";

interface Props {
  recitation: RecitationRead;
  picture: string | null;
  /** The pictures drawn for it, the newest first. */
  drawn: Drawn[];
  /** Its first verse, to hear who it is. */
  src: string | null;
  /** Whether the viewer may add to Studio, and whether they have asked to. */
  studio: { may: boolean; asked: boolean };
}

const VOICES: Record<string, string> = { female: "a woman's voice", male: "a man's voice" };

/**
 * One recitation: whose it is, when readers hear it, its files, and its place in Studio. Every
 * change saves as it is made.
 */
export function RecitationPage(props: Props) {
  const [picturing, setPicturing] = useState(false);
  return (
    <Flow>
      <Page {...props} picturing={picturing} setPicturing={setPicturing} />
    </Flow>
  );
}

function Page({
  recitation: r,
  picture,
  drawn,
  src,
  studio,
  picturing,
  setPicturing,
}: Props & { picturing: boolean; setPicturing: (on: boolean) => void }) {
  const { editable, need, run, say, open, close } = useFlow();
  // One thing is open at a time: a word's choices put the pictures away.
  useEffect(() => {
    if (open) setPicturing(false);
  }, [open, setPicturing]);
  const router = useRouter();
  const [building, setBuilding] = useState(false);
  const upload = useRef<UploadHandle>(null);
  const place = useStudioPlace({
    id: r.id,
    name: r.name,
    called: shortName(r),
    held: r.held,
    studio: r.studio,
  });
  const whole = r.held >= r.verses;
  const language: FlowWord = {
    key: "language",
    text: languageLabel(r.language),
    value: r.language,
    choices: RECITATION_LANGUAGES.map((l) => ({ value: l.id, label: l.label })),
    save: (v) => changeVoice(r, "language", v),
  };
  const short: FlowWord = {
    key: "short",
    text: shortName(r),
    ask: { prompt: "What should the player call them? At most 30 letters", value: shortName(r) },
    save: (v) => setRecitation(r.id, "short_name", v === r.name ? "" : v),
  };
  // Said by a person, never guessed from the name. A synthetic voice is as it sounds.
  const voice: FlowWord = {
    key: "voice",
    text: r.gender ? (VOICES[r.gender] ?? "") : "a man's or a woman's voice",
    missing: !r.gender,
    value: r.gender,
    choices: [
      { value: "female", label: "A woman's voice" },
      { value: "male", label: "A man's voice" },
    ],
    save: (v) => changeVoice(r, "gender", v),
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
    ", in ",
    voice,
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
  return (
    <FlowBody>
      <FlowHead
        compact
        picture={
          <FlowPicture
            label={picture ? "Change the picture" : "Add a picture"}
            open={picturing}
            onPress={() => {
              close();
              setPicturing(!picturing);
            }}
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
                { value: "unlisted", label: "Unlisted", says: "Readers are not offered it" },
              ]}
              choose={(next) => (next === "live" ? makeLive() : publish(false))}
              opens={r.published ? { label: "Open in the Quran", href: "/quran/1" } : undefined}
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
              <FlowStanding
                value={r.is_default ? "first" : "chosen"}
                choices={[
                  {
                    value: "first",
                    label: "Default",
                    says: "Readers hear it until they choose another",
                    live: true,
                  },
                  {
                    value: "chosen",
                    label: "Not the default",
                    says: "Readers hear it once they choose it",
                  },
                ]}
                choose={(next) =>
                  next !== "first"
                    ? say("Make another reciter the default instead.")
                    : r.held
                      ? void run(setDefaultRecitation(r.id), `${shortName(r)} is the default`)
                      : say("Add its verses first.")
                }
              />
            ) : null}
            {r.studio || studio.may ? (
              <FlowStanding
                value={r.studio ? "there" : "not"}
                choices={[
                  {
                    value: "there",
                    label: "In Studio",
                    says: "Others can use its suras",
                    live: true,
                  },
                  { value: "not", label: "Not in Studio", says: "Heard with the Quran alone" },
                ]}
                choose={(next) => place.put(next === "there")}
                opens={
                  r.studio && r.suras.some((s) => s.madeOf)
                    ? { label: "Open in Studio", href: albumHref(r.studio) }
                    : undefined
                }
              />
            ) : null}
            {src ? <Hear name={r.name} recording={{ id: r.id, src }} /> : null}
            {r.published ? (
              <PublicPage size="large" href="/quran/1" label="Open in the Quran" />
            ) : null}
          </>
        }
      />
      {picturing ? (
        <>
          <DrawnPictures
            a="picture"
            drawn={drawn}
            worn={r.picture_path}
            src={picture}
            plain={{ seed: r.id }}
            folder={r.id}
            bucket={PICTURE_BUCKET}
            wear={(path) => setRecitationPicture(r.id, path)}
            remove={removeRecitationPicture}
            lead={
              editable ? (
                <PickAdd
                  label="Build portrait"
                  onSelect={() => {
                    // The figure is a man or a woman by the voice, which is never guessed.
                    if (r.gender) return setBuilding(true);
                    say("Say whose voice it is first.");
                    need("voice");
                  }}
                />
              ) : undefined
            }
          />
          <PortraitSheet
            key={JSON.stringify([r.picture_path, r.language, shortName(r)])}
            recitation={r}
            open={building}
            onClose={() => setBuilding(false)}
          />
        </>
      ) : null}
      {place.dialogs}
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
            making: r.studio?.following.now === s.number,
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
