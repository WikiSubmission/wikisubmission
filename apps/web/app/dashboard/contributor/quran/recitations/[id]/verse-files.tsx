"use client";

import { TRANSLATIONS, type Translation } from "@ws/quran";
import {
  Button,
  Chip,
  ChipGroup,
  FieldDialog,
  Pill,
  Table,
  TableRow,
  Text,
  TextButton,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { recitationUrl } from "../../../../../../lib/quran/recitations";
import { useEditAccess } from "../../../../_frame/edit-access";
import { putVerse, removeVerse } from "./verse-storage";

export interface VerseLine {
  verse: number;
  text: string;
  /** When its file last changed; null where it has none. */
  updated: string | null;
}

/**
 * A sura's verses, each with its words, its recording and what can be done to it: hear it, add or
 * replace its file, remove it. A verse with no file says so and offers Add. Play sura goes from the
 * first recording on, skipping the verses with none, marking each as it is heard; a press on a
 * verse's Play starts there instead. One chip narrows the list to the verses still to record.
 */
export function VerseFiles({
  reciter,
  chapter,
  language,
  backend,
  verses,
}: {
  reciter: string;
  chapter: number;
  language: string;
  backend: string;
  verses: VerseLine[];
}) {
  const router = useRouter();
  const editable = useEditAccess();
  const audio = useRef<HTMLAudioElement | null>(null);
  const chooser = useRef<HTMLInputElement>(null);
  const target = useRef<number | null>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [removing, setRemoving] = useState<number | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [why, setWhy] = useState<{ verse: number; text: string } | null>(null);
  const [pending, start] = useTransition();

  const held = verses.filter((v) => v.updated !== null);
  const missing = verses.filter((v) => v.updated === null);
  const only = onlyMissing && missing.length > 0;
  const lang = language === "arabic" ? "ar" : (TRANSLATIONS[language as Translation]?.lang ?? "en");
  const dir = language === "arabic" ? "rtl" : (TRANSLATIONS[language as Translation]?.dir ?? "ltr");

  const source = (v: VerseLine) =>
    `${recitationUrl(backend, reciter, chapter, v.verse)}?v=${encodeURIComponent(v.updated ?? "")}`;

  // The player walks the sura's recordings as the page last read them.
  const latest = useRef({ held, source });
  latest.current = { held, source };

  const playVerse = (v: VerseLine | undefined) => {
    const player = audio.current;
    if (!player) return;
    if (!v) {
      player.pause();
      setPlaying(null);
      return;
    }
    player.src = source(v);
    setPlaying(v.verse);
    void player.play().catch(() => setPlaying(null));
  };

  // One player for the page; at a verse's end it goes on to the next recording.
  useEffect(() => {
    const player = new Audio();
    audio.current = player;
    const ended = () => {
      setPlaying((now) => {
        const { held: files, source: address } = latest.current;
        const next = now === null ? undefined : files.find((v) => v.verse > now);
        if (!next) return null;
        player.src = address(next);
        void player.play().catch(() => {});
        return next.verse;
      });
    };
    const failed = () => setPlaying(null);
    player.addEventListener("ended", ended);
    player.addEventListener("error", failed);
    return () => {
      player.pause();
      player.removeEventListener("ended", ended);
      player.removeEventListener("error", failed);
    };
  }, []);

  const choose = (verse: number) => {
    target.current = verse;
    chooser.current?.click();
  };
  const send = (file: File | undefined) => {
    const verse = target.current;
    if (!file || verse === null) return;
    setBusy(verse);
    setWhy(null);
    start(async () => {
      const failed = await putVerse(reciter, chapter, verse, file).catch(() => "Not saved.");
      setBusy(null);
      if (failed) setWhy({ verse, text: failed });
      else router.refresh();
    });
  };

  const rows = only ? missing : verses;
  return (
    <>
      <input
        ref={chooser}
        type="file"
        hidden
        accept="audio/mpeg,.mp3"
        onChange={(e) => {
          send(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <Table
        label={`Sura ${chapter} verses`}
        columns={[
          { key: "verse", header: "Verse", kind: "mono" },
          { key: "text", header: "Words", size: "flex", wide: true },
          { key: "state", header: "File", kind: "control" },
          { key: "actions", header: "", kind: "control", alignment: "trailing", size: "fit" },
        ]}
        toolbar={
          <div className="flex flex-wrap items-center gap-sm">
            <Button
              disabled={!held.length}
              onClick={() => playVerse(playing === null ? held[0] : undefined)}
            >
              {playing === null ? "Play sura" : "Stop"}
            </Button>
            {missing.length ? (
              <ChipGroup label="Narrow the verses">
                <Chip
                  selected={only}
                  aria-pressed={only}
                  count={missing.length}
                  onClick={() => setOnlyMissing(!only)}
                >
                  Missing files
                </Chip>
              </ChipGroup>
            ) : null}
          </div>
        }
        empty="This sura has no verses."
      >
        {rows.map((v) => (
          <TableRow
            key={v.verse}
            selected={playing === v.verse}
            cells={{
              verse: `${chapter}:${v.verse}`,
              text: (
                <span dir={dir} lang={lang} className="line-clamp-2">
                  {v.text}
                </span>
              ),
              state:
                v.updated === null ? (
                  <Pill size="small">
                    <Text as="span" font="badge" color="secondary">
                      No file
                    </Text>
                  </Pill>
                ) : (
                  <TextButton
                    aria-label={
                      playing === v.verse
                        ? `Stop ${chapter}:${v.verse}`
                        : `Play ${chapter}:${v.verse}`
                    }
                    onClick={() => playVerse(playing === v.verse ? undefined : v)}
                  >
                    {playing === v.verse ? "Stop" : "Play"}
                  </TextButton>
                ),
              actions: (
                <span className="flex items-center justify-end gap-md">
                  {why?.verse === v.verse ? (
                    <Text as="span" font="caption" color="danger">
                      {why.text}
                    </Text>
                  ) : null}
                  {editable ? (
                    <TextButton
                      disabled={pending && busy === v.verse}
                      aria-label={`${v.updated === null ? "Add" : "Replace"} the file for ${chapter}:${v.verse}`}
                      onClick={() => choose(v.verse)}
                    >
                      {busy === v.verse ? "Saving" : v.updated === null ? "Add" : "Replace"}
                    </TextButton>
                  ) : null}
                  {editable && v.updated !== null ? (
                    <TextButton
                      aria-label={`Remove the file for ${chapter}:${v.verse}`}
                      onClick={() => setRemoving(v.verse)}
                    >
                      Remove
                    </TextButton>
                  ) : null}
                </span>
              ),
            }}
          />
        ))}
      </Table>
      <FieldDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title={`Remove ${chapter}:${removing ?? ""}`}
        note="Its file is deleted and readers skip the verse until another is added."
        destructive
        busy={pending}
        saveLabel="Remove"
        onSave={() => {
          const verse = removing;
          if (verse === null) return;
          start(async () => {
            const failed = await removeVerse(reciter, chapter, verse).catch(() => "Not removed.");
            setRemoving(null);
            if (failed) setWhy({ verse, text: failed });
            else router.refresh();
          });
        }}
      />
    </>
  );
}
