"use client";

import { TRANSLATIONS, type Translation } from "@ws/quran";
import {
  Button,
  HStack,
  PickTile,
  PickTiles,
  Segmented,
  SegmentedItem,
  Switch,
  Text,
  VStack,
} from "@ws/ui";
import { useEffect, useRef, useState } from "react";
import { browserAuth } from "../../../../../../lib/auth/client";
import { PICTURE_BUCKET } from "../../../../../../lib/quran/recitations";
import { useFlow } from "../../../../_frame/flow";
import { setRecitation, setRecitationPicture } from "../../actions";
import type { RecitationRead } from "../../reads";
import {
  drawPortrait,
  faces,
  inscription,
  type Portrait,
  papers,
  portraitPath,
  savedPortrait,
  skins,
} from "./portrait";
import { taken } from "./verse-storage";

function Print({ portrait, large = false }: { portrait: Portrait; large?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) drawPortrait(ref.current, portrait);
  }, [portrait]);
  const side = large ? 600 : 240;
  return <canvas aria-hidden ref={ref} className="size-full" width={side} height={side} />;
}

export async function changeVoice(r: RecitationRead, key: "gender" | "language", value: string) {
  const p = savedPortrait(r.picture_path);
  const save = () => setRecitation(r.id, key, value);
  if (!p || (key === "language" && !p.language)) return save();
  if (key === "gender") {
    p.female = value === "female";
    if (p.female) p.beard = false;
  } else p.language = value;
  return keepPortrait(r.id, p, save);
}

async function keepPortrait(id: string, p: Portrait, before?: () => Promise<string | null>) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1080;
  drawPortrait(canvas, p);
  const file = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.94),
  );
  if (!file) return "Could not make the picture.";
  const path = portraitPath(id, p);
  const { error } = await browserAuth()
    .storage.from(PICTURE_BUCKET)
    .upload(path, file, { contentType: file.type, cacheControl: "31536000" });
  // An earlier choice already has the same immutable file.
  if (error && !taken(error)) return "Could not upload the picture. Try again.";
  // Finish uploading before changing the voice, so a failed upload leaves both as they were.
  const why = await before?.();
  return why ?? setRecitationPicture(id, path);
}

const groups = ["Color", "Face", "Skin", "Hair"] as const;
function choices(group: (typeof groups)[number], p: Portrait): [string, Portrait][] {
  switch (group) {
    case "Color":
      return (Object.keys(papers) as Portrait["paper"][]).map((paper) => [paper, { ...p, paper }]);
    case "Face":
      return (Object.keys(faces) as Portrait["face"][]).map((face) => [face, { ...p, face }]);
    case "Skin":
      return (Object.keys(skins) as Portrait["skin"][]).map((skin) => [skin, { ...p, skin }]);
    case "Hair":
      return [
        [p.female ? "Long" : "Short", { ...p, alternate: false }],
        [p.female ? "Bun" : "Curls", { ...p, alternate: true }],
      ];
  }
}

export function Portraits({ recitation: r }: { recitation: RecitationRead }) {
  const { run, need } = useFlow();
  const [group, setGroup] = useState<(typeof groups)[number]>("Color");
  const [chosen, set] = useState<Portrait>(
    () =>
      savedPortrait(r.picture_path) ?? {
        female: r.gender === "female",
        alternate: false,
        beard: false,
        skin: "Tonal",
        face: "Oval",
        paper: "Clay",
        language: r.language,
      },
  );
  // The voice and the language belong to the recitation, so a change to either is never left behind here.
  const female = r.gender === "female";
  const p: Portrait = {
    ...chosen,
    female,
    beard: chosen.beard && !female,
    language: chosen.language ? r.language : "",
  };
  const [busy, setBusy] = useState(false);
  if (!r.gender)
    return (
      <Button className="self-start" onClick={() => need("voice")}>
        Choose a voice for the portrait
      </Button>
    );
  const current = portraitPath(r.id, p);
  const choose = async () => {
    setBusy(true);
    try {
      await run(keepPortrait(r.id, p), "The picture is changed", () =>
        setRecitationPicture(r.id, r.picture_path),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <VStack spacing="md">
      <HStack spacing="md" className="flex-wrap">
        <div className="size-figure-section overflow-hidden rounded-card">
          <Print portrait={p} large />
        </div>
        <VStack spacing="sm" className="items-start">
          <HStack spacing="sm">
            <Switch
              aria-label="Show the language"
              checked={!!p.language}
              onChange={(on) => set({ ...p, language: on ? r.language : "" })}
            />
            <Text
              lang={r.language === "arabic" ? "ar" : TRANSLATIONS[r.language as Translation]?.lang}
            >
              <bdi>{inscription(r.language)}</bdi>
            </Text>
          </HStack>
          {!p.female ? (
            <HStack spacing="sm">
              <Switch
                aria-label="Beard"
                checked={p.beard}
                onChange={(beard) => set({ ...p, beard })}
              />
              <Text>Beard</Text>
            </HStack>
          ) : null}
          <Button
            variant="primary"
            disabled={busy || current === r.picture_path}
            onClick={() => void choose()}
          >
            Use portrait
          </Button>
        </VStack>
      </HStack>
      <Segmented aria-label="Portrait details" className="self-start">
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
            selected={portraitPath(r.id, choice) === current}
            picture={<Print portrait={choice} />}
            onSelect={() => set(choice)}
          />
        ))}
      </PickTiles>
    </VStack>
  );
}
