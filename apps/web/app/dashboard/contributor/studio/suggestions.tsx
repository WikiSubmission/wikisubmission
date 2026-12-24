"use client";

import type { StudioFill } from "@ws/db/contract";
import {
  Button,
  type ButtonStyle,
  Chip,
  CloseGlyph,
  GlyphButton,
  HStack,
  InPlaceText,
  Setup,
  SetupNames,
  SetupRow,
  SparkleGlyph,
  Text,
  ThinkingStar,
  VStack,
} from "@ws/ui";
import { useEffect, useRef, useState } from "react";
import type { TeamFile } from "../../../../lib/studio";
import { fields, tags } from "../../../../lib/studio";
import { useFlow } from "../../_frame/flow";
import { useUnsaved } from "../../_frame/unsaved";
import { useFiling } from "./filed";
import {
  FILL_ORDER,
  type FileChange,
  type FillKey,
  fillable,
  keeping,
  stillOpen,
  visual,
} from "./filing";
import { fillIn } from "./suggest";

/** Room between two files under the service's own limit on how often it is asked. */
const APART = 2100;

/**
 * What a model offers for what is still empty of a page's files, one file at a time. It stands
 * beside what is already said, to be changed or let go of, and none of it is saved until it is kept.
 */
export function useSuggestions(all: readonly TeamFile[]) {
  const { say } = useFlow();
  const file = useFiling(all);
  /** The file being read. */
  const [reading, setReading] = useState<string | null>(null);
  const [at, setAt] = useState({ now: 0, total: 0 });
  const [found, setFound] = useState<Record<string, StudioFill>>({});
  const [keepingNow, setKeepingNow] = useState(false);
  const control = useRef<AbortController | null>(null);
  useEffect(() => () => control.current?.abort(), []);

  const left = all.filter((a) => fillable(a) && !found[a.id]);
  const of = (a: TeamFile) => stillOpen(a, found[a.id] ?? {});
  const count = all.reduce((n, a) => n + Object.keys(of(a)).length, 0);
  useUnsaved(count > 0 || !!reading);

  const begin = async () => {
    control.current = new AbortController();
    const { signal } = control.current;
    let failed = 0;
    let inRow = 0;
    let made = 0;
    let why = "";
    for (const [i, a] of left.entries()) {
      const began = Date.now();
      setReading(a.id);
      setAt({ now: i + 1, total: left.length });
      try {
        const offered = await fillIn(a, signal);
        made += Object.keys(stillOpen(a, offered)).length;
        setFound((f) => ({ ...f, [a.id]: offered }));
        inRow = 0;
      } catch (error) {
        if (signal.aborted) break;
        why = error instanceof Error ? error.message : "";
        failed += 1;
        inRow += 1;
        // One file may be unreadable; two in a row is the service, which would refuse the rest too.
        if (inRow === 2) break;
      }
      if (i + 1 < left.length)
        await new Promise((go) => setTimeout(go, Math.max(0, APART - (Date.now() - began))));
      if (signal.aborted) break;
    }
    setReading(null);
    if (failed) say(failed === 1 ? why : `${failed} files could not be read. ${why}`, "danger");
    else if (!made && !signal.aborted) say("Nothing to fill in.");
  };

  const keep = async () => {
    const changes: FileChange[] = all.flatMap((a) => {
      const kept = of(a);
      return Object.keys(kept).length ? [keeping(a, kept)] : [];
    });
    setKeepingNow(true);
    const why = await file(changes, count === 1 ? "1 detail kept" : `${count} details kept`);
    setKeepingNow(false);
    if (why) say(why, "danger");
    else setFound({});
  };

  return {
    left,
    of,
    count,
    reading,
    at,
    keepingNow,
    begin,
    keep,
    stop: () => control.current?.abort(),
    letGo: () => setFound({}),
    /** Changes one thing offered, or lets go of it where `value` is empty. */
    set: <K extends FillKey>(id: string, key: K, value: NonNullable<StudioFill[K]>) =>
      setFound((f) => ({ ...f, [id]: { ...f[id], [key]: value } })),
  };
}
export type Suggestions = ReturnType<typeof useSuggestions>;

/** Asks for the details, stops, and keeps what came: one place, whichever is the act now. */
export function SuggestActs({ from, size }: { from: Suggestions; size?: ButtonStyle["size"] }) {
  if (from.reading !== null)
    return (
      <>
        <ThinkingStar announce={false} />
        {from.at.total > 1 ? (
          <Text as="span" font="subhead" color="secondary" role="status">
            {from.at.now} of {from.at.total}
          </Text>
        ) : null}
        <Button size={size} onClick={from.stop}>
          Stop
        </Button>
      </>
    );
  if (from.count)
    return (
      <>
        <Button
          size={size}
          variant="primary"
          disabled={from.keepingNow}
          onClick={() => void from.keep()}
        >
          Keep {from.count} {from.count === 1 ? "detail" : "details"}
        </Button>
        <Button size={size} disabled={from.keepingNow} onClick={from.letGo}>
          Let go
        </Button>
      </>
    );
  return from.left.length ? (
    <Button size={size} onClick={() => void from.begin()}>
      <SparkleGlyph aria-hidden />
      Fill in details
    </Button>
  ) : null;
}

/** What pressing it sends, said where it is pressed. */
export function SuggestNote({ from }: { from: Suggestions }) {
  if (from.count || from.reading !== null || !from.left.length) return null;
  return (
    <Text font="caption" color="tertiary">
      Fill in details sends {from.left.some(visual) ? "a small picture, " : ""}the name and the
      description to an AI provider.
    </Text>
  );
}

const nameOf = (file: TeamFile, key: FillKey) =>
  key === "title"
    ? "Name"
    : key === "kind"
      ? "Type"
      : key === "description"
        ? "Description"
        : key in tags
          ? tags[key as keyof typeof tags][0]
          : (fields[file.medium]?.[key]?.[0] ?? key);

/** What is offered for one file, a row each as it will be filed, changed where it stands. */
export function SuggestedDetails({ file, from }: { file: TeamFile; from: Suggestions }) {
  if (from.reading === file.id) return <ThinkingStar label={`Reading ${file.title}`} />;
  const offered = from.of(file);
  const rows = FILL_ORDER.flatMap((key) => {
    const value = offered[key];
    return value ? [{ key, value, name: nameOf(file, key) }] : [];
  });
  if (!rows.length) return null;
  return (
    <VStack spacing="sm" className="enter min-w-0">
      <HStack spacing="xs">
        <SparkleGlyph aria-hidden color="tertiary" />
        <Text font="subhead" color="tertiary">
          Suggested, not saved
        </Text>
      </HStack>
      <Setup label={`Suggested for ${file.title}`}>
        {rows.map(({ key, value, name }) => (
          <SetupRow key={key} label={name}>
            {Array.isArray(value) ? (
              <SetupNames label={name}>
                {value.map((t) => (
                  <Chip
                    key={t}
                    onDismiss={() =>
                      from.set(
                        file.id,
                        key,
                        value.filter((x) => x !== t),
                      )
                    }
                    dismissLabel={`Let go of ${t}`}
                  >
                    {t}
                  </Chip>
                ))}
              </SetupNames>
            ) : (
              <HStack spacing="xs" alignment="top">
                <div className="min-w-0">
                  <InPlaceText
                    label={name}
                    value={value}
                    font="body"
                    onSave={async (next) => {
                      from.set(file.id, key, next);
                      return null;
                    }}
                  />
                </div>
                <GlyphButton
                  aria-label={`Let go of ${name.toLowerCase()}`}
                  onClick={() => from.set(file.id, key, "")}
                >
                  <CloseGlyph />
                </GlyphButton>
              </HStack>
            )}
          </SetupRow>
        ))}
      </Setup>
    </VStack>
  );
}
