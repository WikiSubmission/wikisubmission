"use client";

import { ArrowOutGlyph, Button, ButtonLink, EmptyState, Grid, Pagination, Text } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BarTrail } from "../../../../components/bar-trail";
import { tried } from "../../../../lib/dashboard/refusals";
import {
  acceptOf,
  albumHref,
  fileInfo,
  holds,
  offeredTerms,
  rights,
  shelves,
  takes,
} from "../../../../lib/studio";
import {
  Flow,
  FlowBody,
  FlowIntro,
  FlowName,
  FlowPart,
  type FlowWord,
  useFlow,
} from "../../_frame/flow";
import { UploadCard } from "../../_frame/flow/upload-card";
import { useUnsaved } from "../../_frame/unsaved";
import { removeAlbum, saveAlbum } from "./actions";
import { type AlbumPatch, MOST_TOGETHER, placesOf, type Told } from "./filing";
import { collectionPage, type Filters, filePage, homeHref, setPage } from "./links";
import type { Collection, Files, Said } from "./reads";
import { useStills } from "./stills";
import { Stands, useChosen } from "./tiles";
import { ToldOf } from "./told";
import { transfer } from "./transfer";
import { capital, keptBy } from "./yours";

interface CollectionProps {
  collection: Collection;
  files: Files;
  told: Told;
  said: Said;
  filters: Filters;
  account: string;
}

/**
 * One collection: whose it is, whether others may add to it, and what its files are held to, said
 * once for all of them; then where files are added, and the files. Only its keeper changes it, and
 * a developer or above, who is told whose it is.
 */
export function CollectionPage(props: CollectionProps) {
  return (
    <Flow>
      <Page {...props} />
    </Flow>
  );
}

function Page({ collection: c, told, files, said, filters, account }: CollectionProps) {
  const { editable, run } = useFlow();
  const router = useRouter();
  const { tile, foot, setChosen } = useChosen(files);
  useStills(
    files.files.filter((a) => files.yours.includes(a.id)),
    editable,
  );
  const parts = useWords(c, said, files.count > 0);
  const styles = [...new Set(files.files.map((a) => a.style))];
  const adding = editable && c.adds;
  const pages = Math.ceil(files.count / MOST_TOGETHER);
  const home = homeHref({ shelf: c.shelf, state: filters.state });
  const at = (page: number) => homeHref({ album: c.id, state: filters.state, page });
  return (
    <FlowBody
      trail={
        <BarTrail
          steps={[
            { label: "Studio", href: homeHref({ state: filters.state }) },
            { label: shelves[c.shelf], href: home },
            { label: c.title },
          ]}
        />
      }
      name={
        <FlowIntro
          name={
            c.keeps ? (
              <FlowName
                within
                label="Collection"
                value={c.title}
                save={(title) => saveAlbum(c.id, { title })}
              />
            ) : (
              <Text as="h2" font="title">
                {c.title}
              </Text>
            )
          }
          parts={parts}
        />
      }
    >
      {editable && c.keeps ? <ToldOf id={c.id} told={told} /> : null}
      {adding ? <AddFiles collection={c} account={account} onPart={setChosen} /> : null}
      {files.count || filters.state ? (
        <div className="flex flex-wrap items-center justify-end gap-sm">
          {files.files.some((a) => a.state === "review") ? (
            <ButtonLink className="mr-auto" href={albumHref(c.id)} target="_blank" rel="noreferrer">
              <ArrowOutGlyph aria-hidden />
              Public page
            </ButtonLink>
          ) : null}
          <Stands
            state={filters.state}
            go={(state) => {
              setChosen([]);
              router.push(collectionPage(c.id, state), { scroll: false });
            }}
          />
        </div>
      ) : null}
      {/* Each style by itself, so all of one is seen, and chosen, together. */}
      {styles.map((style) => {
        const held = (
          <Grid key={style} base={2} cols={3} lg={4} spacing="md">
            {files.files.filter((a) => a.style === style).map(tile)}
          </Grid>
        );
        return styles.length > 1 ? (
          <FlowPart key={style} title={style || "Other"}>
            {held}
          </FlowPart>
        ) : (
          held
        );
      })}
      {files.files.length || (adding && !filters.state) ? null : (
        <EmptyState>{filters.state ? "Nothing here matches." : "Nothing is added yet."}</EmptyState>
      )}
      {editable && c.keeps && !files.count && !filters.state ? (
        <Button
          destructive
          className="w-fit"
          onClick={() =>
            void run(removeAlbum(c.id), `${c.title} is removed`).then((gone) => {
              if (gone) router.push(home);
            })
          }
        >
          Remove collection
        </Button>
      ) : null}
      {pages > 1 ? (
        <Pagination
          page={filters.page}
          pages={pages}
          previous={filters.page > 1 ? at(filters.page - 1) : null}
          next={filters.page < pages ? at(filters.page + 1) : null}
        />
      ) : null}
      {foot}
    </FlowBody>
  );
}

/** What is said of a collection, as a sentence its keeper presses to change. */
function useWords(c: Collection, said: Said, holding: boolean): Array<string | FlowWord> {
  const { run } = useFlow();
  const save =
    (patch: AlbumPatch, follows = false) =>
    async () => {
      const why = await tried(saveAlbum(c.id, patch));
      if (!why && follows && holding)
        void run(Promise.resolve(null), "Saved for its files too, except those that say otherwise");
      return why;
    };
  const word = (
    key: "credit" | "source" | "rights" | "terms",
    text: string,
    missing: boolean,
    rest: Pick<FlowWord, "choices" | "ask">,
  ): FlowWord => ({
    key,
    text,
    missing: missing && c.keeps,
    still: !c.keeps,
    value: c[key],
    save: (v) => save({ [key]: v.trim() }, true)(),
    ...rest,
  });
  const before = (key: "credit" | "source") =>
    said[key].length ? { choices: said[key].map((v) => ({ value: v, label: v })) } : {};
  const share = c.shelf === "community";
  const unsaid = c.rights === "pending";
  // Someone who only reads is not asked what is still to be said.
  const credited = c.credit || c.keeps;
  const from = !share && (c.source || c.keeps);
  const right = !share && (!unsaid || c.keeps);
  const free = c.terms.replace(/\.$/u, "");
  const terms = right ? `${free[0]?.toLowerCase() ?? ""}${free.slice(1)}` : free;
  return [
    `${capital(keptBy(c))}, `,
    {
      key: "open",
      text: c.open ? "open to other contributors" : "closed to other contributors",
      still: !c.keeps,
      value: c.open ? "open" : "closed",
      choices: [
        { value: "closed", label: "Closed to others" },
        { value: "open", label: "Open to others" },
      ],
      save: (v) => save({ open: v === "open" })(),
    },
    ", ",
    {
      key: "ai_label",
      text: c.ai_label ? "with the AI label" : "without the AI label",
      still: !c.keeps,
      value: c.ai_label ? "with" : "without",
      choices: [
        { value: "without", label: "No AI label" },
        { value: "with", label: "AI label" },
      ],
      save: (v) => save({ ai_label: v === "with" })(),
    },
    ".",
    ...(credited
      ? [
          " Credited to ",
          word("credit", c.credit || "whom", !c.credit, {
            ...before("credit"),
            ask: {
              prompt: "Who should its files be credited to?",
              more: "Someone else",
              value: c.credit,
            },
          }),
          from ? ", from " : ".",
        ]
      : from
        ? [" From "]
        : []),
    ...(from
      ? [
          word("source", c.source || "where", !c.source, {
            ...before("source"),
            ask: { prompt: "Where are its files from?", more: "Somewhere else", value: c.source },
          }),
          ".",
        ]
      : []),
    ...(right
      ? [
          " ",
          word("rights", unsaid ? "Rights to check" : (rights[c.rights] ?? c.rights), unsaid, {
            choices: Object.entries(rights).map(([value, label]) => ({ value, label })),
          }),
          ", ",
        ]
      : [" "]),
    word("terms", terms || (right ? "no terms given" : "No terms given"), false, {
      choices: offeredTerms.map((t) => ({ value: t, label: t })),
      ask: {
        prompt: "On what terms may others use its files?",
        more: "Other terms",
        value: c.terms,
      },
    }),
    ".",
  ];
}

/**
 * Files chosen or dropped here, each sent in turn and kept as a draft of the collection. One opens
 * on its page and several open together, to be said what they are at once.
 */
function AddFiles({
  collection: c,
  account,
  onPart,
}: {
  collection: Collection;
  account: string;
  /** Some arrived and some did not: those that did are chosen here, and the rest are named. */
  onPart: (ids: string[]) => void;
}) {
  const { say } = useFlow();
  const router = useRouter();
  const [now, setNow] = useState<string | null>(null);
  useUnsaved(now !== null);

  const bring = async (files: File[]) => {
    const sent: string[] = [];
    const failed: string[] = [];
    // Each has the number its name gives it among those it came with.
    const places = placesOf(files.map((f) => f.name));
    for (const [i, file] of files.entries()) {
      const of = files.length > 1 ? `${i + 1} of ${files.length}, ` : "";
      const info = fileInfo(file.name, file.size);
      if ("error" in info) {
        failed.push(`${file.name}: ${info.error}`);
        continue;
      }
      if (!holds(c.shelf, info.mime)) {
        failed.push(`${file.name}: ${shelves[c.shelf]} takes ${takes(c.shelf)}.`);
        continue;
      }
      try {
        setNow(`Sending ${of}${file.name}`);
        sent.push(
          await transfer(
            file,
            account,
            { album: c.id, shelf: c.shelf, place: places[i] ?? null },
            (done) => setNow(`Sending ${of}${file.name}, ${done}%`),
          ),
        );
      } catch (error) {
        failed.push(`${file.name}: ${error instanceof Error ? error.message : "Not sent."}`);
      }
    }
    setNow(null);
    const [first] = sent;
    if (!failed.length && first && sent.length <= MOST_TOGETHER)
      return router.push(sent.length === 1 ? filePage(first) : setPage(sent));
    router.refresh();
    if (sent.length > 1) onPart(sent.slice(0, MOST_TOGETHER));
    if (failed.length)
      say(
        failed.length === 1
          ? (failed[0] ?? "")
          : `${failed.length} files were not added. ${failed[0]}`,
        "danger",
      );
    else say(`${sent.length} files added`);
  };

  return (
    <UploadCard
      title={`Add to ${c.title}`}
      note={now ?? `${capital(takes(c.shelf))}, at most 4 GB each.`}
      action="Add files"
      busy={now !== null}
      accept={acceptOf(c.shelf)}
      multiple
      bring={(files) => void bring(files)}
    />
  );
}
