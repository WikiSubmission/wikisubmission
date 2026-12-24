"use client";

import { Button, Chip, ChipGroup, EmptyState, Grid, MediaTile, Pagination, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Flow, FlowBody, FlowPart, useFlow } from "../../_frame/flow";
import { UploadCard } from "../../_frame/flow/upload-card";
import { useUnsaved } from "../../_frame/unsaved";
import { useListSearch } from "../library/list-search";
import { MOST_TOGETHER, readable } from "./filing";
import { type Filters, filePage, homeHref, setPage } from "./links";
import { FilePicture } from "./picture";
import type { Shelf, StudioFile } from "./reads";
import { accept, fileInfo, media, nouns, states } from "./studio";
import { transfer } from "./transfer";

interface HomeProps {
  shelves: Shelf[];
  filters: Filters;
  /** How many a page holds, where one group is shown alone. */
  size: number;
  account: string;
}

/**
 * Studio: add files, then everything there is by where it stands, as pictures. A file opens on its
 * own page; several are chosen and set together.
 */
export function StudioHome(props: HomeProps) {
  return (
    <Flow>
      <Home {...props} />
    </Flow>
  );
}

function Home({ shelves, filters, size, account }: HomeProps) {
  const { editable } = useFlow();
  // The drafts chosen to be set together; null while none are being chosen.
  const [chosen, setChosen] = useState<string[] | null>(null);
  const { search, words, navigate } = useListSearch(filters.q, (q) =>
    homeHref({ ...filters, q, page: 1 }),
  );
  const go = (change: Partial<Filters>) => {
    setChosen(null);
    navigate(homeHref({ ...filters, q: words, page: 1, ...change }));
  };
  const some = shelves.some((s) => s.count);
  const narrowed = !!(filters.q || filters.medium);
  return (
    <FlowBody>
      {editable ? <AddFiles account={account} onPart={setChosen} /> : null}
      {some || narrowed ? (
        <VStack spacing="sm">
          {search("Search Studio")}
          <ChipGroup label="What to show">
            {[
              ["", "All"] as const,
              ...Object.entries(media),
              ["archives", "Archives"] as const,
            ].map(([key, label]) => (
              <Chip key={key} selected={filters.medium === key} onClick={() => go({ medium: key })}>
                {label}
              </Chip>
            ))}
          </ChipGroup>
        </VStack>
      ) : null}
      {shelves.map((shelf) =>
        shelf.count || (filters.state && narrowed) ? (
          <Files
            key={shelf.state}
            shelf={shelf}
            alone={!!filters.state}
            // What is put away is brought back on its own page first.
            choosing={editable && shelf.state !== "archived"}
            chosen={chosen}
            setChosen={setChosen}
            go={go}
          />
        ) : null,
      )}
      {some ? null : (
        <EmptyState>{narrowed ? "Nothing here matches." : "Nothing is added yet."}</EmptyState>
      )}
      {filters.state && (shelves[0]?.count ?? 0) > size ? (
        <Pagination
          page={filters.page}
          pages={Math.ceil((shelves[0]?.count ?? 0) / size)}
          previous={filters.page > 1 ? homeHref({ ...filters, page: filters.page - 1 }) : null}
          next={
            filters.page * size < (shelves[0]?.count ?? 0)
              ? homeHref({ ...filters, page: filters.page + 1 })
              : null
          }
        />
      ) : null}
    </FlowBody>
  );
}

const typeOf = (a: StudioFile) => {
  if (!a.mime) return "Not finished";
  const noun = nouns[a.medium]?.[0] ?? a.medium;
  return a.kind || `${noun[0]?.toUpperCase()}${noun.slice(1)}`;
};

/** One group of files as a wall of pictures, opened one at a time or chosen to be set together. */
function Files({
  shelf: { state, files, count },
  alone,
  choosing,
  chosen,
  setChosen,
  go,
}: {
  shelf: Shelf;
  alone: boolean;
  choosing: boolean;
  chosen: string[] | null;
  setChosen: (ids: string[] | null) => void;
  go: (change: Partial<Filters>) => void;
}) {
  const router = useRouter();
  const open = choosing ? chosen : null;
  const can = files.filter(readable);
  const toggle = (id: string) =>
    setChosen(open?.includes(id) ? open.filter((x) => x !== id) : [...(open ?? []), id]);
  const act = open ? (
    <>
      <Button
        variant="primary"
        disabled={!open.length || open.length > MOST_TOGETHER}
        onClick={() => {
          const [first] = open;
          if (first) router.push(open.length === 1 ? filePage(first) : setPage(open));
        }}
      >
        {open.length ? `Edit ${open.length}` : "Edit"}
      </Button>
      <Button onClick={() => setChosen([...new Set([...open, ...can.map((a) => a.id)])])}>
        Choose all
      </Button>
      <Button onClick={() => setChosen(null)}>Cancel</Button>
    </>
  ) : (
    <>
      {choosing && can.length > 1 ? <Button onClick={() => setChosen([])}>Choose</Button> : null}
      {alone ? (
        <Button onClick={() => go({ state: null })}>Show every group</Button>
      ) : count > files.length ? (
        <Button onClick={() => go({ state })}>Show all {count.toLocaleString("en-US")}</Button>
      ) : null}
    </>
  );
  const acts = open || alone || (choosing && can.length > 1) || count > files.length;
  return (
    <FlowPart title={states[state]} action={acts ? act : null}>
      {files.length ? (
        <Grid base={2} cols={3} lg={4} spacing="md">
          {files.map((a) => (
            <MediaTile
              key={a.id}
              {...(open
                ? {
                    // What never arrived whole cannot be chosen, so it opens nothing here.
                    onClick: () => readable(a) && toggle(a.id),
                    chosen: readable(a) ? open.includes(a.id) : undefined,
                  }
                : { href: filePage(a.id) })}
              artwork={<FilePicture file={a} />}
              title={a.title}
              subtitle={typeOf(a)}
            />
          ))}
        </Grid>
      ) : null}
    </FlowPart>
  );
}

/**
 * Files chosen or dropped here, each sent in turn and kept as a draft. One opens on its page and
 * several open together, to be said what they are at once.
 */
function AddFiles({
  account,
  onPart,
}: {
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
    for (const [i, file] of files.entries()) {
      const place = files.length > 1 ? `${i + 1} of ${files.length}, ` : "";
      const info = fileInfo(file.name, file.size);
      if ("error" in info) {
        failed.push(`${file.name}: ${info.error}`);
        continue;
      }
      try {
        setNow(`Sending ${place}${file.name}`);
        sent.push(
          await transfer(file, account, undefined, (done) =>
            setNow(`Sending ${place}${file.name}, ${done}%`),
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
      title="New files"
      note={
        now ??
        "Pictures, video, audio, PDF or ZIP, at most 4 GB each. Choose them or drop them here."
      }
      action="Add files"
      busy={now !== null}
      accept={accept}
      multiple
      bring={(files) => void bring(files)}
    />
  );
}
