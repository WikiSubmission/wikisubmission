"use client";

import {
  Button,
  ButtonLink,
  Chip,
  ChipGroup,
  EmptyState,
  FieldDialog,
  GlyphButton,
  HStack,
  PlayGlyph,
  StopGlyph,
  TrashGlyph,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState, useTransition } from "react";
import { count, plural } from "../../../../../../../lib/format";
import {
  Flow,
  FlowBody,
  FlowIntro,
  FlowName,
  FlowPart,
  FlowRow,
  FlowRows,
  useFlow,
  useRecording,
} from "../../../../../_frame/flow";
import { Letters } from "../../../letters";
import { recitationHref, recitationSuraHref } from "../../../links";
import { AddVerses } from "../add-verses";
import { RemoveFiles } from "../remove-files";
import { keepUp } from "../studio-actions";
import { putVerse, removeVerse } from "../verse-storage";

interface Verse {
  verse: number;
  text: string;
  src: string | null;
}
interface Props {
  reciter: { id: string; name: string };
  chapter: number;
  title: string;
  last: number;
  lang: string;
  verses: Verse[];
}

/**
 * One sura of a recitation, read and heard verse by verse: a verse's row plays it, and the sura
 * goes on from there through every verse that has a file. A verse with none says so and takes one.
 */
export function SuraPage(props: Props) {
  const { verses } = props;
  const after = useCallback(
    (id: string) => {
      const at = verses.findIndex((v) => String(v.verse) === id);
      const next = at < 0 ? undefined : verses.slice(at + 1).find((v) => v.src);
      return next?.src ? { id: String(next.verse), src: next.src } : null;
    },
    [verses],
  );
  return (
    <Flow after={after}>
      <Page {...props} />
    </Flow>
  );
}

function Page({ reciter, chapter, title, last, lang, verses }: Props) {
  const { editable, run } = useFlow();
  const router = useRouter();
  const chooser = useRef<HTMLInputElement>(null);
  const target = useRef<number | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [narrowed, setNarrowed] = useState(false);
  const [removing, setRemoving] = useState<number | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const held = verses.filter((v) => v.src);
  const missing = verses.length - held.length;
  const only = narrowed && missing > 0;
  const above = useMemo(
    () => [{ label: reciter.name, href: recitationHref(reciter.id) }],
    [reciter],
  );
  const choose = (verse: number) => {
    target.current = verse;
    chooser.current?.click();
  };
  const send = async (file: File | undefined) => {
    const verse = target.current;
    if (!file || verse === null) return;
    setBusy(verse);
    const kept = await run(
      putVerse(reciter.id, chapter, verse, file).then((failed) =>
        failed ? `${chapter}:${verse}. ${failed}` : null,
      ),
      `${chapter}:${verse} is in`,
    );
    setBusy(null);
    if (!kept) return;
    // Its file in Studio follows, where it is there.
    void keepUp(reciter.id).catch(() => {});
    router.refresh();
  };
  const step = (to: number, label: string) =>
    to >= 1 && to <= last ? (
      <ButtonLink href={recitationSuraHref(reciter.id, to)} aria-label={`${label}, sura ${to}`}>
        {label}
      </ButtonLink>
    ) : null;
  return (
    <FlowBody>
      <FlowIntro
        name={<FlowName label="Sura" value={`${chapter}. ${title}`} above={above} />}
        parts={[
          missing
            ? `${count(held.length)} of ${plural(verses.length, "verse", "verses")} recorded by ${reciter.name}.`
            : `All ${plural(verses.length, "verse", "verses")} recorded by ${reciter.name}.`,
        ]}
        acts={
          <>
            {held[0] ? <PlaySura verses={held} /> : null}
            {step(chapter - 1, "Previous")}
            {step(chapter + 1, "Next")}
            <RemoveFiles
              reciter={reciter.id}
              name={reciter.name}
              chapter={chapter}
              held={held.length}
            />
          </>
        }
      />
      {editable ? <AddVerses reciter={reciter.id} chapter={chapter} /> : null}
      <FlowPart
        title="Verses"
        action={
          missing ? (
            <ChipGroup label="Narrow the verses">
              <Chip
                selected={only}
                aria-pressed={only}
                count={missing}
                onClick={() => setNarrowed(!only)}
              >
                Missing
              </Chip>
            </ChipGroup>
          ) : null
        }
      >
        {verses.length ? (
          <FlowRows>
            {verses
              .filter((v) => !only || !v.src)
              .map((v) => (
                <VerseRow
                  key={v.verse}
                  chapter={chapter}
                  lang={lang}
                  verse={v}
                  busy={busy === v.verse}
                  onChoose={() => choose(v.verse)}
                  onRemove={() => {
                    setWhy(null);
                    setRemoving(v.verse);
                  }}
                />
              ))}
          </FlowRows>
        ) : (
          <EmptyState>This sura has no verses.</EmptyState>
        )}
      </FlowPart>
      <input
        ref={chooser}
        type="file"
        hidden
        accept="audio/mpeg,.mp3"
        onChange={(e) => {
          void send(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <FieldDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title={`Remove ${chapter}:${removing ?? ""}`}
        note="Its file is deleted, and readers skip the verse until another is added."
        destructive
        busy={pending}
        error={why ?? undefined}
        saveLabel="Remove"
        onSave={() => {
          if (removing === null) return;
          start(async () => {
            const failed = await removeVerse(reciter.id, chapter, removing).catch(
              () => "Not removed.",
            );
            if (failed) return setWhy(failed);
            setRemoving(null);
            router.refresh();
          });
        }}
      />
    </FlowBody>
  );
}

/** Plays the sura from its first recorded verse, or stops whichever is playing. */
function PlaySura({ verses }: { verses: Verse[] }) {
  const [first] = verses;
  const { toggle, stop, playing } = useRecording(
    first?.src ? { id: String(first.verse), src: first.src } : null,
  );
  return (
    <Button variant="primary" onClick={playing ? stop : toggle}>
      {playing ? <StopGlyph aria-hidden /> : <PlayGlyph aria-hidden />}
      {playing ? "Stop" : "Play sura"}
    </Button>
  );
}

function VerseRow({
  chapter,
  lang,
  verse: v,
  busy,
  onChoose,
  onRemove,
}: {
  chapter: number;
  lang: string;
  verse: Verse;
  busy: boolean;
  onChoose: () => void;
  onRemove: () => void;
}) {
  const { editable } = useFlow();
  const recording = v.src ? { id: String(v.verse), src: v.src } : null;
  const { toggle } = useRecording(recording);
  const key = `${chapter}:${v.verse}`;
  return (
    <FlowRow
      picture={<Letters>{v.verse}</Letters>}
      title={v.src ? key : `${key}, no file yet`}
      note={v.text}
      noteLang={lang}
      recording={recording}
      onOpen={v.src ? toggle : editable ? onChoose : () => {}}
      actions={
        editable ? (
          <HStack spacing="xs" className="shrink-0">
            <Button
              size="small"
              disabled={busy}
              aria-label={`${v.src ? "Replace" : "Add"} the file for ${key}`}
              onClick={onChoose}
            >
              {busy ? "Adding" : v.src ? "Replace" : "Add"}
            </Button>
            {v.src ? (
              <GlyphButton aria-label={`Remove the file for ${key}`} onClick={onRemove}>
                <TrashGlyph color="tertiary" />
              </GlyphButton>
            ) : null}
          </HStack>
        ) : null
      }
    />
  );
}
