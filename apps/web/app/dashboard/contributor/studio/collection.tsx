"use client";

import { ButtonLink, EmptyState, Grid, Pagination, Text } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BarTrail } from "../../../../components/bar-trail";
import type { Collaborator } from "../../../../lib/collaborators";
import { tried } from "../../../../lib/dashboard/refusals";
import {
  acceptOf,
  albumHref,
  collectionSorts,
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
  FlowStanding,
  type FlowWord,
  useFlow,
} from "../../_frame/flow";
import { UploadCard } from "../../_frame/flow/upload-card";
import { PublicPage } from "../../_frame/public-page";
import { useUnsaved } from "../../_frame/unsaved";
import { recitationHref } from "../quran/links";
import { removeAlbum, saveAlbum, setAccess, sortAlbum, standAlbum } from "./actions";
import {
  type Access,
  type AlbumPatch,
  type Invitee,
  MOST_TOGETHER,
  placesOf,
  type Told,
} from "./filing";
import { collectionPage, type Filters, filePage, homeHref, setPage } from "./links";
import type { Collection, Files, Said } from "./reads";
import { useStills } from "./stills";
import { Stands, useChosen } from "./tiles";
import { ToldOf } from "./told";
import { transfer } from "./transfer";
import { capital, keptBy } from "./yours";

interface CollectionProps {
  collection: Collection & { code: string };
  /** The recitation whose suras this is, which alone says whether they are in Studio. */
  recitation: string | null;
  standingInfo: { live: string[]; ready: string[]; total: number };
  files: Files;
  told: Told & { sort_by: string };
  collaborators: readonly Collaborator[];
  invitees: readonly Invitee[];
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

function Page({
  collection: c,
  recitation,
  standingInfo: { live, ready, total },
  told,
  collaborators,
  invitees,
  files,
  said,
  filters,
  account,
}: CollectionProps) {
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
  const [changing, setChanging] = useState(false);
  const changeStanding = async (publish: boolean) => {
    const ids = publish ? ready : live;
    setChanging(true);
    try {
      await run(
        standAlbum(c.id, ids, publish),
        publish ? "Collection is live" : "Collection unlisted",
        () => standAlbum(c.id, ids, !publish),
      );
    } finally {
      setChanging(false);
    }
  };
  const at = (page: number) => homeHref({ album: c.id, state: filters.state, page });
  const sorts = Object.entries(collectionSorts).map(([value, label]) => ({ value, label }));
  if (c.keeps)
    parts.push(
      " Sort files ",
      {
        key: "sort_by",
        text: (
          sorts.find((item) => item.value === told.sort_by)?.label ?? collectionSorts.custom
        ).toLowerCase(),
        value: told.sort_by,
        choices: sorts,
        save: async (next) => {
          const ok = await run(sortAlbum(c.id, next), "Collection order saved", () =>
            sortAlbum(c.id, told.sort_by),
          );
          if (ok && filters.page > 1) router.replace(at(1), { scroll: false });
          return null;
        },
      },
      ".",
    );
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
          acts={
            <>
              {editable && recitation ? (
                <ButtonLink size="large" href={recitationHref(recitation)}>
                  Manage on recitation
                </ButtonLink>
              ) : null}
              {editable && c.keeps && !recitation ? (
                <FlowStanding
                  value={live.length ? "review" : "draft"}
                  busy={changing}
                  choices={[
                    ...(live.length || ready.length
                      ? [
                          {
                            value: "review",
                            label: "Live",
                            live: true,
                            says: live.length
                              ? `${live.length} public`
                              : `Publish all ready files (${ready.length})`,
                          },
                        ]
                      : []),
                    {
                      value: "draft",
                      label: "Unlisted",
                      says: live.length
                        ? `Take down all live files (${live.length})`
                        : total
                          ? "No files are live"
                          : "Add files to publish",
                    },
                  ]}
                  choose={(value) => void changeStanding(value === "review")}
                  remove={{
                    label: "Delete collection",
                    note: total
                      ? "Move or delete all files first, including any put away."
                      : `Delete ${c.title}? This cannot be undone.`,
                    remove: () => removeAlbum(c.id),
                    onRemoved: () => router.push(home),
                  }}
                />
              ) : null}
              {live.length ? <PublicPage size="large" href={albumHref(c)} /> : null}
            </>
          }
          parts={parts}
        />
      }
    >
      {editable && c.keeps ? (
        <ToldOf
          id={c.id}
          told={told}
          collaborators={collaborators}
          invitees={c.invite_only && !c.open ? invitees : null}
        />
      ) : null}
      {adding ? <AddFiles collection={c} account={account} onPart={setChosen} /> : null}
      {files.count || filters.state ? (
        // At the line's end beside nothing, as on Studio's own page beside its search; on a phone
        // it starts the line, since it is nearly the line's width and reads as pushed aside.
        <div className="flex flex-wrap items-center gap-sm md:justify-end">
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

const accessChoices: Record<Access, string> = {
  all: "Open to all",
  closed: "Closed to others",
  invited: "Invite only",
};
const accessSays: Record<Access, string> = {
  all: "Open to all contributors",
  closed: "Closed to others",
  invited: "Invite only",
};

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
  const access: Access = c.open ? "all" : c.invite_only ? "invited" : "closed";
  const share = c.shelf === "community";
  const unsaid = c.rights === "pending";
  // Someone who only reads is not asked what is still to be said.
  const credited = c.credit || c.keeps;
  const from = !share && (c.source || c.keeps);
  const right = !share && (!unsaid || c.keeps);
  const terms = capital(c.terms.replace(/\.$/u, ""));
  return [
    `${capital(keptBy(c))}. `,
    {
      key: "open",
      text: accessSays[access],
      still: !c.keeps,
      value: access,
      choices: (["all", "closed", "invited"] as const).map((value) => ({
        value,
        label: accessChoices[value],
      })),
      save: (v) => setAccess(c.id, v as Access),
    },
    ". ",
    {
      key: "ai_label",
      text: c.ai_label ? "AI label on" : "AI label off",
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
          ".",
        ]
      : []),
    ...(from
      ? [
          " From ",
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
          ". ",
        ]
      : [" "]),
    word("terms", terms || "No terms given", false, {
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
