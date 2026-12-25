"use client";

import {
  Chip,
  Disclosure,
  HStack,
  PlusGlyph,
  Setup,
  SetupNames,
  SetupRow,
  Text,
  Unfold,
  VStack,
} from "@ws/ui";
import type { ReactNode } from "react";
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

const choicesOf = (of: Record<string, string>) =>
  Object.entries(of).map(([value, label]) => ({ value, label }));

/**
 * The facts of the files, each a word pressed to change it. One said of many goes to those without
 * an answer, so what was already said of one is kept; once each has one, it goes to all.
 */
function useFacts(all: readonly TeamFile[], said: Said) {
  const file = useFiling(all);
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
  /** Names said before, and another. */
  const named = (key: "credit" | "source", prompt: string, more: string): Partial<FlowWord> => {
    const { value } = standingOf(all, key);
    return {
      ...(said[key].length ? { choices: said[key].map((v) => ({ value: v, label: v })) } : {}),
      ask: { prompt, more, value: value ?? undefined },
    };
  };
  return {
    word,
    credit: word("credit", (v) => v, named("credit", "Who should be credited?", "Someone else")),
    source: word("source", (v) => v, named("source", "Where is it from?", "Somewhere else")),
    rights: word("rights", (v) => rights[v] ?? v, { choices: choicesOf(rights) }),
    origin: word("origin", (v) => origins[v]?.[0] ?? v, {
      choices: Object.entries(origins).map(([value, [label]]) => ({ value, label })),
    }),
  };
}

/**
 * What the files are, as one short sentence, whether it is one file's or a hundred's: its type, its
 * collection, whom to credit and on what terms. Where it is from and what allows its use are the
 * collection's to say for it, so they are asked here only while they are missing, and otherwise stand
 * among its details.
 */
export function useSentence(all: readonly TeamFile[], said: Said): Array<string | FlowWord> {
  const file = useFiling(all);
  const { word, credit, source, rights: allowed } = useFacts(all, said);
  const one = all.length === 1;
  const held = [...new Set(all.map((a) => a.medium))];
  const medium = held.length === 1 ? held[0] : undefined;
  const noun = held.map((m) => nouns[m]?.[one ? 0 : 1] ?? m);
  const mediumText = namesOf(noun);
  const lower = (v: string) => (/^[A-Z][a-z]/.test(v) ? `${v[0]?.toLowerCase()}${v.slice(1)}` : v);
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
  // A collection's files are of its category, and only the archives hold any medium.
  const { held: into, word: albumWord } = useAlbumWord(all, said);
  const archived = into?.shelf === "archives";

  const share = all.every(isShare);
  const kind =
    medium && !share
      ? word("kind", (v) => v, {
          choices: (kinds[medium] ?? []).map((k) => ({ value: k, label: k })),
          ask: { prompt: "What kind is it?", more: "Another kind" },
        })
      : null;
  // A type says the medium too, so it stands for it: "Illustration in Chapter artwork".
  const leads = kind && !archived && standingOf(all, "kind").value ? kind : null;
  const live = all.filter((a) => a.state === "review").length;
  return [
    ...(leads
      ? [leads]
      : [
          ...(one ? ["A "] : []),
          {
            key: "medium",
            text: one ? mediumText : `${mediumText[0]?.toUpperCase()}${mediumText.slice(1)}`,
            value: medium,
            still: !archived,
            choices: choicesOf(media),
            save: (v: string) => file(all.map((a) => movedTo(a, v))),
          },
        ]),
    " in ",
    albumWord,
    ...(kind && !leads ? [", ", kind] : []),
    ", credited to ",
    credit,
    ...(source.missing ? [", from ", source] : []),
    ...(share ? [". ", termsWord] : [", ", termsWord]),
    ".",
    ...(allowed.missing ? [" ", allowed, "."] : []),
    // One file's standing is on its button.
    ...(!one && live ? [` ${live === all.length ? "All" : live} live.`] : []),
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

interface Row {
  word: FlowWord;
  tag?: TagKey;
  held: readonly string[];
  /** Answers offered while it is asked for: its few choices, or those given to other files. */
  offers?: ReadonlyArray<{ value: string; label: string }>;
  clear?: (() => void) | undefined;
}

const plain = (said: readonly string[]) => said.map((v) => ({ value: v, label: v }));

/** One thing said of the files: what stands, a way to say it or another, and what is offered. */
function DetailRow({ row, all }: { row: Row; all: readonly TeamFile[] }) {
  const { editable, open, press, ask, choose } = useFlow();
  const file = useFiling(all);
  const { word, tag, held, clear } = row;
  const offers = (row.offers ?? []).filter(
    (o) => !tag || !held.some((h) => h.toLowerCase() === o.label.toLowerCase()),
  );
  if (!editable)
    return (
      <SetupRow label={word.text}>
        <Text>{held.join(", ")}</Text>
      </SetupRow>
    );
  return (
    <SetupRow label={word.text}>
      <VStack spacing="sm">
        <SetupNames label={word.text}>
          {held.map((t) => (
            <Chip
              key={t}
              className="max-w-full"
              onClick={() => press(word)}
              {...(tag
                ? { onDismiss: () => void file(removing(all, tag, t), `${t} is removed`) }
                : clear
                  ? { onDismiss: clear }
                  : {})}
              dismissLabel={`Remove ${tag ? t : word.text}`}
            >
              <span className="block truncate">{t}</span>
            </Chip>
          ))}
          {/* A detail given is changed by its own chip; there is always room for another tag. */}
          {tag || !held.length ? (
            <Chip
              icon={<PlusGlyph />}
              aria-label={`Add ${word.text.toLowerCase()}`}
              selected={open === word.key}
              onClick={() => press(word)}
            >
              Add
            </Chip>
          ) : null}
        </SetupNames>
        <Unfold spacing="sm" open={open === word.key && offers.length > 0}>
          <HStack role="group" aria-label={`${word.text} to choose from`} spacing="xs" wrap>
            {offers.slice(0, 12).map((o) => (
              <Chip
                key={o.value}
                size="small"
                selected={o.value === word.value}
                onClick={() => choose(word, o.value)}
              >
                {o.label}
              </Chip>
            ))}
            {word.choices && word.ask?.more ? (
              <Chip size="small" onClick={() => ask(word)}>
                {word.ask.more}
              </Chip>
            ) : null}
          </HStack>
        </Unfold>
      </VStack>
    </SetupRow>
  );
}

/**
 * What else is said of the files. Their subjects are in sight, since they are what finds them; the
 * rest folds away under one name, a row for each, so nothing optional stands asking to be filled in.
 * `lead` is what stands over the folded rows (Fill in details, once the file says enough without it).
 */
export function Filed({
  all,
  said,
  lead,
}: {
  all: readonly TeamFile[];
  said: Said;
  lead?: ReactNode;
}) {
  const { editable } = useFlow();
  const file = useFiling(all);
  const tagWord = useTagWord(all);
  const facts = useFacts(all, said);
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

  const tagRow = (key: TagKey): Row => ({
    word: tagWord(key),
    tag: key,
    held: sharedTags(all, key),
    offers: plain(said[key]),
  });
  /** A fact the sentence leaves out while it has its answer. */
  const factRow = (key: "source" | "rights" | "origin", name: string): Row[] => {
    const word = facts[key];
    if (word.missing) return [];
    const { value, differ } = standingOf(all, key);
    return [
      {
        word: { ...word, text: name },
        held: value || differ ? [word.text] : [],
        offers: word.choices ?? [],
        ...(key === "origin" ? { clear: () => clear({ origin: "" }, name) } : {}),
      },
    ];
  };
  const more: Row[] = [
    ...tagKeys.filter((key) => key !== "subjects").map(tagRow),
    ...Object.entries({
      ...(medium ? fields[medium] : {}),
      ...(archival ? archiveFields : {}),
    }).map(([key, [name, prompt]]): Row => {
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
    // A collection made in several styles, and where a file stands in it.
    ...(album
      ? [
          {
            held: style ? [style] : [],
            offers: plain(said.style),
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
    ...(all.every(isShare)
      ? []
      : [
          ...factRow("source", "From"),
          ...factRow("rights", "Rights"),
          ...factRow("origin", "How it was made"),
        ]),
  ].filter((row) => editable || row.held.length);
  const subjects = tagRow("subjects");
  return (
    <VStack spacing="md" className="min-w-0">
      {editable || subjects.held.length ? (
        <Setup label="Subjects">
          <DetailRow row={subjects} all={all} />
        </Setup>
      ) : null}
      {editable || more.length || archival ? (
        <Disclosure heading="h2" headingFont="heading" summary="More details">
          <VStack spacing="md" className="pt-md">
            {lead}
            <Setup label="More details">
              {more.map((row) => (
                <DetailRow key={row.word.key} row={row} all={all} />
              ))}
              {editable || archival ? (
                <SetupRow label="Archives">
                  {!editable ? (
                    <Text>From the archives</Text>
                  ) : archival ? (
                    <Chip
                      {...(kept
                        ? {}
                        : {
                            onDismiss: () =>
                              void file(all.map((a) => ({ id: a.id, patch: { archival: false } }))),
                          })}
                      dismissLabel="Not from the archives"
                    >
                      From the archives
                    </Chip>
                  ) : (
                    <Chip
                      icon={<PlusGlyph />}
                      aria-label="Add to the archives"
                      onClick={() =>
                        void file(all.map((a) => ({ id: a.id, patch: { archival: true } })))
                      }
                    >
                      Add
                    </Chip>
                  )}
                </SetupRow>
              ) : null}
            </Setup>
          </VStack>
        </Disclosure>
      ) : null}
    </VStack>
  );
}
