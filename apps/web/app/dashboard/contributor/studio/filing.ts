import type { StudioSuggestion } from "@ws/db/contract";
import { type Asset, type TagKey, terms } from "./studio.ts";

// How one file or many are spoken of at once, apart from how that is drawn, so it can be tested.

/** What can be changed of a file. */
export type FilePatch = Partial<
  Pick<
    Asset,
    | "title"
    | "medium"
    | "kind"
    | "description"
    | "credit"
    | "source"
    | "origin"
    | "rights"
    | "terms"
    | "archival"
    | "state"
    | "details"
    | TagKey
  >
>;
export interface FileChange {
  id: string;
  patch: FilePatch;
}

/** The most files set together, which their page's address still holds. */
export const MOST_TOGETHER = 100;

/** The facts a sentence holds that a file needs before it is ready. */
export const FACTS = ["kind", "origin", "credit", "source", "rights", "terms"] as const;
export type Fact = (typeof FACTS)[number];

const lacks = (a: Asset, key: Fact) => (key === "rights" ? a.rights === "pending" : !a[key].trim());

export interface Standing {
  /** What every file that has an answer says, or null where they differ or none has one. */
  value: string | null;
  /** How many have no answer. */
  missing: number;
  /**
   * The files a new answer goes to: the ones without, so what was said of the others stays, or all
   * of them once each has one.
   */
  takes: Asset[];
}

export function standingOf(files: readonly Asset[], key: Fact): Standing {
  const without = files.filter((a) => lacks(a, key));
  const said = new Set(files.filter((a) => !lacks(a, key)).map((a) => a[key]));
  return {
    value: said.size === 1 ? ([...said][0] ?? null) : null,
    missing: without.length,
    takes: without.length ? without : [...files],
  };
}

/** What a file still needs before it is ready, in the order its page shows it. */
export function gapsOf(a: Asset): (Fact | "file" | "subjects" | "description")[] {
  return [
    ...(a.mime ? [] : (["file"] as const)),
    ...FACTS.filter((key) => lacks(a, key)),
    ...(a.subjects.length ? [] : (["subjects"] as const)),
    ...(a.description.trim() ? [] : (["description"] as const)),
  ];
}

/**
 * What stands between drafts and ready: the first word to answer in their sentence, and what else
 * they lack. A type belongs to a medium, so files of several media have no one word for it.
 */
export function readiness(drafts: readonly Asset[]) {
  const ready = drafts.filter((a) => !gapsOf(a).length);
  const gaps = new Set(drafts.flatMap(gapsOf));
  const mixed = new Set(drafts.map((a) => a.medium)).size > 1;
  const ask = FACTS.find((f) => gaps.has(f) && !(f === "kind" && mixed)) ?? null;
  return {
    ready,
    ask,
    wants: [
      ...(ask ? ["what the sentence asks for"] : []),
      ...(mixed && gaps.has("kind") ? ["a type"] : []),
      ...(gaps.has("subjects") ? ["a subject"] : []),
      ...(gaps.has("description") ? ["a description"] : []),
      ...(gaps.has("file") ? ["the rest of its upload"] : []),
    ],
  };
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The tags every one of the files has. */
export const sharedTags = (files: readonly Asset[], key: TagKey) =>
  (files[0]?.[key] ?? []).filter((t) => files.every((a) => a[key].some((x) => same(x, t))));

/** A detail every one of the files gives alike. */
export function sharedDetail(files: readonly Asset[], key: string): string {
  const said = new Set(files.map((a) => detailsOf(a)[key] ?? ""));
  return said.size === 1 ? ([...said][0] ?? "") : "";
}

export function detailsOf(a: Asset): Record<string, string> {
  const d = a.details;
  if (!d || typeof d !== "object" || Array.isArray(d)) return {};
  return Object.fromEntries(
    Object.entries(d).filter((e): e is [string, string] => typeof e[1] === "string"),
  );
}

/** Tags typed or chosen, added to each file that lacks them. */
export const adding = (files: readonly Asset[], key: TagKey, typed: string): FileChange[] =>
  files.flatMap((a) => {
    const next = terms([...a[key], typed].join(","));
    return next.length === a[key].length ? [] : [{ id: a.id, patch: { [key]: next } }];
  });

export const removing = (files: readonly Asset[], key: TagKey, tag: string): FileChange[] =>
  files.map((a) => ({ id: a.id, patch: { [key]: a[key].filter((t) => !same(t, tag)) } }));

export const detailing = (files: readonly Asset[], key: string, value: string): FileChange[] =>
  files.map((a) => {
    const { [key]: _was, ...rest } = detailsOf(a);
    return { id: a.id, patch: { details: value ? { ...rest, [key]: value } : rest } };
  });

/** Suggestions a file does not have as tags already. */
export const newTo = (a: Asset, proposed: readonly StudioSuggestion[]) =>
  proposed.filter((s) => !a[s.field].some((t) => same(t, s.label)));

/** A file's suggestions kept as its tags. */
export function keeping(a: Asset, proposed: readonly StudioSuggestion[]): FileChange {
  const patch: FilePatch = {};
  for (const { field, label } of proposed)
    patch[field] = terms([...(patch[field] ?? a[field]), label].join(","));
  return { id: a.id, patch };
}

/** The way back from changes: what each file said before of what they touch. */
export const before = (files: readonly Asset[], changes: readonly FileChange[]): FileChange[] =>
  changes.flatMap(({ id, patch }) => {
    const a = files.find((f) => f.id === id);
    if (!a) return [];
    return [
      {
        id,
        patch: Object.fromEntries(Object.keys(patch).map((k) => [k, a[k as keyof FilePatch]])),
      },
    ];
  });

export const readable = (a: Asset) => !!a.mime && a.state !== "archived";
export const visual = (a: Asset) => /^(image|video)\//.test(a.mime ?? "");
