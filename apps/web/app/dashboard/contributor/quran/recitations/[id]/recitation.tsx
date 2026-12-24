"use client";

import { Artwork, Button, PauseGlyph, PlayGlyph } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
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
import { ActsMenu } from "../../../../_frame/more-menu";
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
import { useStudioPlace } from "../studio-place";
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
  return (
    <FlowBody>
      <FlowHead
        compact
        picture={
          <Portrait
            src={picture}
            seed={r.id}
            choose={() => bring.choose()}
            remove={() =>
              void run(setRecitationPicture(r.id, ""), "The picture is gone", () =>
                setRecitationPicture(r.id, r.picture_path),
              )
            }
          />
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
      {bring.field}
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

/** The reciter's picture: pressed, it brings one, or where there is one, changes it or takes it away. */
function Portrait({
  src,
  seed,
  choose,
  remove,
}: {
  src: string | null;
  seed: string;
  choose: () => void;
  remove: () => void;
}) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <span ref={anchor} className="block w-full">
        <FlowPicture
          label={src ? "Change or remove the picture" : "Add a picture"}
          {...(src ? { open } : {})}
          onPress={src ? () => setOpen((o) => !o) : choose}
        >
          <Artwork src={src} seed={seed} size="fill" />
        </FlowPicture>
      </span>
      <ActsMenu
        anchor={anchor}
        open={open}
        onClose={() => setOpen(false)}
        label="Picture"
        items={[
          { title: "Change picture", onSelect: choose },
          { title: "Remove picture", destructive: true, onSelect: remove },
        ]}
      />
    </>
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
