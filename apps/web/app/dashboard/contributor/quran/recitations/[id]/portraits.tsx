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
import { useEffect, useId, useRef, useState } from "react";
import { browserAuth } from "../../../../../../lib/auth/client";
import { PICTURE_BUCKET, shortName } from "../../../../../../lib/quran/recitations";
import { useFlow } from "../../../../_frame/flow";
import { setRecitation, setRecitationPicture } from "../../actions";
import type { RecitationRead } from "../../reads";
import {
  arabicScript,
  type Beard,
  beards,
  changeLanguage,
  drawPortrait,
  faces,
  firstPortrait,
  hairs,
  NAME_LENGTH,
  type Portrait,
  papers,
  portraitPath,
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

/**
 * A change to whose voice it is or its language, which a built portrait follows: the figure becomes
 * the other voice's, and words that only named the language name the new one. Words an editor
 * wrote are left as written.
 */
export async function changeVoice(r: RecitationRead, key: "gender" | "language", value: string) {
  const kept = savedPortrait(r.picture_path, shortName(r), r.language);
  const save = () => setRecitation(r.id, key, value);
  if (!kept) return save();
  if (key === "gender") return keepPortrait(r.id, voiced(kept, value as Voice), save);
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
  // Finish uploading before changing the voice, so a failed upload leaves both as they were.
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
    const kept = await run(keepPortrait(r.id, p), "The picture is changed", () =>
      setRecitationPicture(r.id, r.picture_path),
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
              selected={portraitPath(r.id, choice) === portraitPath(r.id, p)}
              picture={<Print portrait={choice} group={group} />}
              onSelect={() => set(choice)}
            />
          ))}
        </PickTiles>
      </VStack>
    </Sheet>
  );
}
