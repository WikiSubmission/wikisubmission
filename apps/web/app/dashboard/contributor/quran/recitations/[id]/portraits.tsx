"use client";

import { TRANSLATIONS, type Translation } from "@ws/quran";
import {
  Button,
  HStack,
  Input,
  PickTile,
  PickTiles,
  Segmented,
  SegmentedItem,
  Sheet,
  Text,
  VStack,
} from "@ws/ui";
import { memo, useEffect, useId, useRef, useState } from "react";
import { browserAuth } from "../../../../../../lib/auth/client";
import { PICTURE_BUCKET, shortName } from "../../../../../../lib/quran/recitations";
import { useFlow } from "../../../../_frame/flow";
import { setRecitation, setRecitationPicture, setRecitationPublished } from "../../actions";
import type { RecitationRead } from "../../reads";
import {
  arabicScript,
  type Beard,
  beards,
  changeCredit,
  changeLanguage,
  drawPortrait,
  faces,
  firstPortrait,
  hairs,
  NAME_LENGTH,
  type Portrait,
  papers,
  portraitPath,
  sameDrawing,
  savedPortrait,
  skins,
  type Voice,
  voiced,
  WORDS,
} from "./portrait";
import { taken } from "./verse-storage";

function Print({ portrait, group }: { portrait: Portrait; group?: Group }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) drawPortrait(ref.current, portrait, group);
  }, [portrait, group]);
  const side = group ? 240 : 600;
  return <canvas aria-hidden ref={ref} className="size-full" width={side} height={side} />;
}

const Thumbnail = memo(
  Print,
  (before, after) => before.group === after.group && sameDrawing(before.portrait, after.portrait),
);

function defaultPortrait(r: RecitationRead, voice: Voice) {
  return firstPortrait(voice, r.language, shortName(r));
}

export function DefaultPortrait({ recitation: r }: { recitation: RecitationRead }) {
  if (r.gender !== "female" && r.gender !== "male") return null;
  return (
    <div className="aspect-square overflow-hidden rounded-card">
      <Print portrait={defaultPortrait(r, r.gender)} />
    </div>
  );
}

// Older drafts may already have a voice but no portrait.
export async function publishWithPortrait(r: RecitationRead) {
  if (!savedPortrait(r.picture_path)) {
    if (r.gender !== "female" && r.gender !== "male") return "Say whose voice it is first.";
    const why = await keepPortrait(r.id, defaultPortrait(r, r.gender));
    if (why) return why;
  }
  return setRecitationPublished(r.id, true);
}

/** Redraw only when a change to the recitation affects the portrait. */
export async function changeReciter(
  r: RecitationRead,
  key: "gender" | "language" | "name" | "short_name",
  value: string,
) {
  const kept = savedPortrait(r.picture_path, shortName(r), r.language);
  const save = () => setRecitation(r.id, key, value);
  if (key === "gender" && (value === "female" || value === "male")) {
    return keepPortrait(r.id, kept ? voiced(kept, value) : defaultPortrait(r, value), save);
  }
  if (!kept || key === "gender") return save();
  if (key === "name" || key === "short_name") {
    const next = changeCredit(kept, r, key, value);
    return next === kept ? save() : keepPortrait(r.id, next, save);
  }
  const next = changeLanguage(kept, r.language, value);
  if (next.english === kept.english && next.native === kept.native) return save();
  return keepPortrait(r.id, next, save);
}

async function keepPortrait(id: string, p: Portrait, before?: () => Promise<string | null>) {
  const path = portraitPath(id, p);
  if (path.length > 300) return "Shorten the words on the picture and try again.";
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1080;
  drawPortrait(canvas, p);
  const file = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.94),
  );
  if (!file) return "Could not make the picture.";
  const { error } = await browserAuth()
    .storage.from(PICTURE_BUCKET)
    .upload(path, file, { contentType: file.type, cacheControl: "31536000" });
  // An earlier choice already has the same immutable file.
  if (error && !taken(error)) return "Could not upload the picture. Try again.";
  // Finish uploading before changing the recitation so a failed upload leaves both as they were.
  const why = await before?.();
  return why ?? setRecitationPicture(id, path);
}

const GROUPS = ["Color", "Face", "Skin", "Hair", "Facial hair", "Glasses"] as const;
type Group = (typeof GROUPS)[number];

function choices(group: Group, p: Portrait): [string, Portrait][] {
  switch (group) {
    case "Color":
      return (Object.keys(papers) as Portrait["paper"][]).map((paper) => [paper, { ...p, paper }]);
    case "Face":
      return (Object.keys(faces) as Portrait["face"][]).map((face) => [face, { ...p, face }]);
    case "Skin":
      return (Object.keys(skins) as Portrait["skin"][]).map((skin) => [skin, { ...p, skin }]);
    case "Hair":
      return hairs[p.voice].map((hair) => [hair, { ...p, hair }]);
    case "Facial hair":
      return (Object.keys(beards) as Beard[]).map((beard) => [beards[beard], { ...p, beard }]);
    case "Glasses":
      return [
        ["None", { ...p, glasses: false }],
        ["Round", { ...p, glasses: true }],
      ];
  }
}

/**
 * The portrait builder: the picture as it will be, the words on it, and each part chosen by its
 * picture. Nothing is kept until Use portrait.
 */
export function PortraitSheet({
  recitation: r,
  open,
  onClose,
}: {
  recitation: RecitationRead;
  open: boolean;
  onClose: () => void;
}) {
  const { run } = useFlow();
  const words = useId();
  const voice: Voice = r.gender === "female" ? "female" : "male";
  const [group, setGroup] = useState<Group>("Color");
  const [chosen, set] = useState<Portrait>(() => {
    const name = shortName(r);
    return (
      savedPortrait(r.picture_path, name, r.language) ?? firstPortrait(voice, r.language, name)
    );
  });
  const [busy, setBusy] = useState(false);
  // The voice belongs to the recitation, so a change to it is never left behind here.
  const p = voiced(chosen, voice);
  const groups = GROUPS.filter((g) => g !== "Facial hair" || voice === "male");
  const use = async () => {
    setBusy(true);
    const previous = savedPortrait(r.picture_path, shortName(r), r.language);
    const kept = await run(
      keepPortrait(r.id, p),
      "The portrait is changed",
      previous ? () => keepPortrait(r.id, previous) : undefined,
    );
    setBusy(false);
    if (kept) onClose();
  };
  return (
    <Sheet
      open={open}
      // A sheet mid-save stays until the picture is kept or refused.
      onClose={() => (busy ? undefined : onClose())}
      title="Portrait"
      footer={
        <Button
          variant="primary"
          size="large"
          disabled={busy || portraitPath(r.id, p) === r.picture_path}
          onClick={() => void use()}
        >
          Use portrait
        </Button>
      }
    >
      <VStack spacing="md">
        <HStack spacing="md" className="flex-col items-center md:flex-row">
          <div className="size-figure-section shrink-0 overflow-hidden rounded-card">
            <Print portrait={p} />
          </div>
          <VStack spacing="sm" className="w-full min-w-0 md:flex-1">
            {(
              [
                ["english", "Language in English"],
                ["native", "Native name"],
                ["reciter", "Reciter’s name"],
              ] as const
            ).map(([key, label]) => (
              <VStack key={key} spacing="xs">
                <Text as="label" htmlFor={words + key} font="subhead" color="secondary">
                  {label}
                </Text>
                <Input
                  id={words + key}
                  value={chosen[key]}
                  maxLength={key === "reciter" ? NAME_LENGTH : WORDS}
                  placeholder="Optional"
                  dir="auto"
                  lang={
                    arabicScript(chosen[key])
                      ? TRANSLATIONS[r.language as Translation]?.lang
                      : undefined
                  }
                  onChange={(e) => set({ ...chosen, [key]: e.target.value })}
                />
              </VStack>
            ))}
          </VStack>
        </HStack>
        <Segmented aria-label="Parts of the portrait" className="self-start">
          {groups.map((g) => (
            <SegmentedItem as="button" key={g} selected={group === g} onClick={() => setGroup(g)}>
              {g}
            </SegmentedItem>
          ))}
        </Segmented>
        <PickTiles key={group} label={group}>
          {choices(group, p).map(([label, choice]) => (
            <PickTile
              key={label}
              label={label}
              selected={sameDrawing(choice, p)}
              picture={<Thumbnail portrait={choice} group={group} />}
              onSelect={() => set(choice)}
            />
          ))}
        </PickTiles>
      </VStack>
    </Sheet>
  );
}
