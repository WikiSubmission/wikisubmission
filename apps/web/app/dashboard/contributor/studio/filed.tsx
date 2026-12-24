"use client";

import { Chip, HStack, PlusGlyph, Setup, SetupNames, SetupRow, Text, Unfold, VStack } from "@ws/ui";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { tried } from "../../../../lib/dashboard/refusals";
import type { TeamFile } from "../../../../lib/studio";
import {
  archiveFields,
  fields,
  isShare,
  kinds,
  media,
  nouns,
  offeredTerms,
  origins,
  rights,
  shelves,
  type TagKey,
  tagKeys,
  tags,
} from "../../../../lib/studio";
import { type FlowWord, namesOf, type Save, useFlow } from "../../_frame/flow";
import { saveFiles, startAlbum } from "./actions";
import {
  adding,
  before,
  detailing,
  type Fact,
  type FileChange,
  fits,
  intoAlbum,
  movedTo,
  removing,
  sharedDetail,
  sharedTags,
  standingOf,
} from "./filing";
import type { Collection, Said } from "./reads";
import { keptBy } from "./yours";

const files = (n: number) => `${n} ${n === 1 ? "file" : "files"}`;

/** Saves changes, and where they touch more than one file says how many, with the way back. */
export function useFiling(all: readonly TeamFile[]) {
  const { run } = useFlow();
  return async (changes: FileChange[], said?: string): Save => {
    if (!changes.length) return null;
    const back = before(all, changes);
    const why = await tried(saveFiles(changes));
    if (!why && (said || changes.length > 1))
      void run(Promise.resolve(null), said ?? `${files(changes.length)} changed`, () =>
        saveFiles(back),
      );
    return why;
  };
}

/** Said of a fact no file has yet, of one some lack, and where the files differ. */
const ASKS: Record<Fact, readonly [missing: string, differ: string]> = {
  kind: ["what kind", "several kinds"],
  origin: ["made how", "made in different ways"],
  credit: ["whom", "different people"],
  source: ["where", "different places"],
  rights: ["Rights to check", "Different rights"],
  terms: ["on what terms", "different terms"],
};

/**
 * What the files are, as one sentence, whether it is one file's or a hundred's. A word said of
 * many goes to those without an answer, so what was already said of one is kept; once each has
 * one, it goes to all.
 */
export function useSentence(all: readonly TeamFile[], said: Said): Array<string | FlowWord> {
  const file = useFiling(all);
  const one = all.length === 1;
  const held = [...new Set(all.map((a) => a.medium))];
  const medium = held.length === 1 ? held[0] : undefined;
  const noun = held.map((m) => nouns[m]?.[one ? 0 : 1] ?? m);
  const mediumText = namesOf(noun);

  const word = (key: Fact, shown: (value: string) => string, rest: Partial<FlowWord>): FlowWord => {
    const { value, missing, takes } = standingOf(all, key);
    const [asks, differ] = ASKS[key];
    return {
      key,
      text: missing
        ? missing === all.length
          ? asks
          : `${asks} for ${missing}`
        : value === null
          ? differ
          : shown(value),
      missing: missing > 0,
      value: missing ? undefined : (value ?? undefined),
      save: (v) => file(takes.map((a) => ({ id: a.id, patch: { [key]: v } }))),
      ...rest,
    };
  };
  const choices = (of: Record<string, string>) =>
    Object.entries(of).map(([value, label]) => ({ value, label }));
  /** Names said before, and another. */
  const named = (key: "credit" | "source", prompt: string, more: string): Partial<FlowWord> => {
    const { value } = standingOf(all, key);
    return {
      ...(said[key].length ? { choices: said[key].map((v) => ({ value: v, label: v })) } : {}),
      ask: { prompt, more, value: value ?? undefined },
    };
  };
  const lower = (v: string) => (/^[A-Z][a-z]/.test(v) ? `${v[0]?.toLowerCase()}${v.slice(1)}` : v);

  const credit = word(
    "credit",
    (v) => v,
    named("credit", "Who should be credited?", "Someone else"),
  );
  const saidTerms = standingOf(all, "terms");
  const termsWord = word("terms", (v) => (all.every(isShare) ? v : lower(v)).replace(/\.$/u, ""), {
    ...(saidTerms.missing || saidTerms.value
      ? {}
      : { text: all.every(isShare) ? "No terms given" : ASKS.terms[1] }),
    choices: offeredTerms.map((t) => ({ value: t, label: t })),
    ask: {
      prompt: "On what terms may others use it?",
      more: "Other terms",
      value: saidTerms.value ?? undefined,
    },
  });
  const told = [
    ...(medium
      ? [
          ", ",
          word("kind", lower, {
            choices: (kinds[medium] ?? []).map((k) => ({ value: k, label: k })),
            ask: { prompt: "What kind is it?", more: "Another kind" },
          }),
        ]
      : []),
    ", ",
    word("origin", (v) => origins[v]?.[1] ?? v, {
      choices: Object.entries(origins).map(([value, [label]]) => ({ value, label })),
    }),
    ", credited to ",
    credit,
    ", from ",
    word("source", (v) => v, named("source", "Where is it from?", "Somewhere else")),
    ". ",
    word("rights", (v) => rights[v] ?? v, { choices: choices(rights) }),
    ", ",
    termsWord,
    ".",
  ];

  // A collection's files are of its category, and only the archives hold any medium.
  const { held: into, word: albumWord } = useAlbumWord(all, said);
  const archived = into?.shelf === "archives";

  const ready = all.filter((a) => a.state === "review").length;
  const away = all.filter((a) => a.state === "archived").length;
  return [
    ...(one ? ["A "] : []),
    {
      key: "medium",
      text: one ? mediumText : `${mediumText[0]?.toUpperCase()}${mediumText.slice(1)}`,
      value: medium,
      still: !archived,
      choices: choices(media),
      save: (v) => file(all.map((a) => movedTo(a, v))),
    },
    " in ",
    albumWord,
    // Someone who may change another's files is told whose they are.
    ...(into && !into.mine ? [`, ${keptBy(into)}`] : []),
    // A share says whom to credit and, where they are known, its terms.
    ...(all.every(isShare) ? [", credited to ", credit, ". ", termsWord, "."] : told),
    ...(one
      ? [ready ? " Live." : away ? " Put away." : ""].filter(Boolean)
      : ready
        ? [` ${ready === all.length ? "All" : ready} live.`]
        : []),
  ];
}

/** The most collections offered at once, those of the files' own category first. */
const OFFERED = 16;

/** The collection the files are in, and the others they may go to. */
function useAlbumWord(all: readonly TeamFile[], said: Said) {
  const file = useFiling(all);
  const ids = [...new Set(all.map((a) => a.album))];
  const held = ids.length === 1 ? said.collections.find((c) => c.id === ids[0]) : undefined;
  const home = held?.shelf ?? said.collections.find((c) => c.id === ids[0])?.shelf;
  const first = (c: Collection) => (c.id === held?.id ? 0 : c.shelf === home ? 1 : 2);
  const offered = said.collections
    .filter((c) => c.id === held?.id || (c.adds && all.every((a) => fits(a, c.shelf))))
    .sort((a, b) => first(a) - first(b) || Number(b.mine) - Number(a.mine))
    .slice(0, OFFERED);
  const word: FlowWord = {
    key: "album",
    // A recitation's sura stays in its recitation's collection.
    still: all.some((a) => a.recitation),
    text: held?.title ?? "several collections",
    value: held?.id,
    choices: offered.map((c) => ({
      value: c.id,
      label: [
        c.title,
        ...(c.shelf === home ? [] : [shelves[c.shelf].toLowerCase()]),
        ...(c.mine ? [] : [keptBy(c)]),
      ].join(", "),
    })),
    ask: { prompt: "What is the new collection called?", more: "New collection" },
    save: async (v, typed) => {
      const chosen = typed ? undefined : offered.find((c) => c.id === v);
      if (chosen) return file(intoAlbum(all, chosen));
      if (!home) return NOT_SAVED_SHORT;
      const made = await tried(startAlbum(home, v));
      if (typeof made === "string") return made;
      return "why" in made ? made.why : file(intoAlbum(all, { id: made.id, shelf: home }));
    },
  };
  return { held, word };
}

/** What a tag is asked with. */
function useTagWord(all: readonly TeamFile[]) {
  const file = useFiling(all);
  return (key: TagKey): FlowWord => ({
    key,
    text: tags[key][0],
    ask: { prompt: tags[key][1] },
    save: (typed) => file(adding(all, key, typed)),
  });
}

/**
 * What the files are filed under: a row for each thing said of them all, and the rest offered by
 * name, so what is not given takes no room. It reads on from their sentence, with no heading.
 */
export function Filed({ all, said }: { all: readonly TeamFile[]; said: Said }) {
  const { editable, open, press, choose } = useFlow();
  const file = useFiling(all);
  const tagWord = useTagWord(all);
  const medium = all.every((a) => a.medium === all[0]?.medium) ? all[0]?.medium : undefined;
  const archival = all.every((a) => a.archival);

  const clear = (patch: FileChange["patch"], name: string) =>
    void file(
      all.map((a) => ({ id: a.id, patch })),
      `${name} is removed`,
    );
  const [first] = all;
  const album = all.every((a) => a.album === first?.album) ? first?.album : null;
  // In the archives' own collections, that is where a file is from for as long as it is there.
  const kept = said.collections.some(
    (c) => c.shelf === "archives" && all.some((a) => a.album === c.id),
  );
  const style = all.every((a) => a.style === first?.style) ? (first?.style ?? "") : "";
  const place = all.length === 1 ? first?.place : null;
  const words: Array<{
    word: FlowWord;
    tag?: TagKey;
    held: readonly string[];
    /** Answers given to other files, offered while it is asked for. */
    offers?: readonly string[];
    clear?: () => void;
  }> = [
    ...tagKeys.map((key) => ({
      word: tagWord(key),
      tag: key,
      held: sharedTags(all, key),
      offers: said[key],
    })),
    // A collection made in several styles, and where a file stands in it.
    ...(album
      ? [
          {
            held: style ? [style] : [],
            offers: said.style,
            clear: () => clear({ style: "" }, "Style"),
            word: {
              key: "style",
              text: "Style",
              ask: { prompt: "Which style of the collection is it?", value: style },
              save: (v: string) =>
                v.trim().length > 60
                  ? Promise.resolve("A style is at most 60 characters.")
                  : file(all.map((a) => ({ id: a.id, patch: { style: v.trim() } }))),
            },
          },
        ]
      : []),
    // A recitation's sura is numbered by its sura.
    ...(album && all.length === 1 && !first?.recitation
      ? [
          {
            held: place ? [String(place)] : [],
            clear: () => clear({ place: null }, "Number"),
            word: {
              key: "place",
              text: "Number",
              ask: { prompt: "What is its number in the collection?", value: String(place ?? "") },
              save: (v: string) => {
                const n = Number(v);
                return Number.isInteger(n) && n >= 1 && n <= 9999
                  ? file(all.map((a) => ({ id: a.id, patch: { place: n } })))
                  : Promise.resolve("Its number is a whole number from 1 to 9999.");
              },
            },
          },
        ]
      : []),
    ...Object.entries({
      ...(medium ? fields[medium] : {}),
      ...(archival ? archiveFields : {}),
    }).map(([key, [name, prompt]]) => {
      const value = sharedDetail(all, key);
      return {
        held: value ? [value] : [],
        clear: () => void file(detailing(all, key, ""), `${name} is removed`),
        word: {
          key: `detail-${key}`,
          text: name,
          ask: { prompt, value },
          save: (v: string) => file(detailing(all, key, v)),
        },
      };
    }),
  ];
  const rows = words.filter((w) => w.held.length);
  const known = words.find((w) => w.offers && w.word.key === open);
  const offered = known?.offers
    ? known.offers.filter((t) => !known.held.some((h) => h.toLowerCase() === t.toLowerCase()))
    : [];
  if (!editable && !rows.length && !archival) return null;
  return (
    <VStack spacing="md" className="min-w-0">
      {rows.length || archival ? (
        <Setup label="Filed under">
          {rows.map(({ word, tag, held, clear }) => (
            <SetupRow key={word.key} label={word.text}>
              {!editable ? (
                <Text>{held.join(", ")}</Text>
              ) : tag ? (
                <SetupNames label={word.text}>
                  {held.map((t) => (
                    <Chip
                      key={t}
                      onClick={() => press(word)}
                      onDismiss={() => void file(removing(all, tag, t), `${t} is removed`)}
                      dismissLabel={`Remove ${t}`}
                    >
                      {t}
                    </Chip>
                  ))}
                </SetupNames>
              ) : (
                <Chip
                  className="max-w-full"
                  onClick={() => press(word)}
                  {...(clear ? { onDismiss: clear } : {})}
                  dismissLabel={`Remove ${word.text}`}
                >
                  <span className="block truncate">{held[0]}</span>
                </Chip>
              )}
            </SetupRow>
          ))}
          {archival ? (
            <SetupRow label="Kept in">
              {editable ? (
                <Chip
                  {...(kept
                    ? {}
                    : {
                        onDismiss: () =>
                          void file(all.map((a) => ({ id: a.id, patch: { archival: false } }))),
                      })}
                  dismissLabel="Not from the archives"
                >
                  The archives
                </Chip>
              ) : (
                <Text>The archives</Text>
              )}
            </SetupRow>
          ) : null}
        </Setup>
      ) : null}
      {editable ? (
        <VStack spacing="sm">
          <HStack role="group" aria-label="Add" spacing="xs" wrap>
            {words.map(({ word, tag, held }) =>
              // A detail given is changed on its own row; there is always room for another tag.
              tag || !held.length ? (
                <Chip
                  key={word.key}
                  icon={<PlusGlyph />}
                  selected={open === word.key}
                  onClick={() => press(word)}
                >
                  {word.text}
                </Chip>
              ) : null,
            )}
            {archival ? null : (
              <Chip
                icon={<PlusGlyph />}
                onClick={() => void file(all.map((a) => ({ id: a.id, patch: { archival: true } })))}
              >
                From the archives
              </Chip>
            )}
          </HStack>
          <Unfold spacing="sm" open={offered.length > 0}>
            <HStack role="group" aria-label="Used before" spacing="xs" wrap>
              {offered.slice(0, 12).map((t) => (
                <Chip key={t} size="small" onClick={() => known && choose(known.word, t)}>
                  {t}
                </Chip>
              ))}
            </HStack>
          </Unfold>
        </VStack>
      ) : null}
    </VStack>
  );
}
