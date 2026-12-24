"use client";

import {
  Button,
  EmptyState,
  Grid,
  MediaTile,
  Pagination,
  Segmented,
  SegmentedItem,
  Shelf,
  Spacer,
  Text,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BarTrail } from "../../../../components/bar-trail";
import { AlbumPicture } from "../../../../components/studio/album-picture";
import { StudioPicture } from "../../../../components/studio/studio-picture";
import { tried } from "../../../../lib/dashboard/refusals";
import {
  accept,
  countOf,
  fileInfo,
  type State,
  type StudioItem,
  shelves as shelfNames,
  states,
  type TeamFile,
  typeOf,
} from "../../../../lib/studio";
import { Flow, FlowBody, FlowFoot, FlowName, FlowPart, useFlow } from "../../_frame/flow";
import { UploadCard } from "../../_frame/flow/upload-card";
import { useUnsaved } from "../../_frame/unsaved";
import { useListSearch } from "../library/list-search";
import { renameAlbum, saveFiles } from "./actions";
import { MOST_TOGETHER, placesOf, readable } from "./filing";
import { type Filters, filePage, homeHref, setPage } from "./links";
import type { ShelfOf, studioAlbum } from "./reads";
import { transfer } from "./transfer";

interface HomeProps {
  any: boolean;
  recent: StudioItem<TeamFile>[];
  shelves: ShelfOf[];
  /** One album alone, in place of the shelves. */
  album: Awaited<ReturnType<typeof studioAlbum>>;
  filters: Filters;
  /** How many a page holds, where one shelf is shown alone. */
  size: number;
  account: string;
}

/**
 * Studio: add files, then what there is, the newest first and a shelf for each kind of thing, so a
 * library of any size is walked by its shelves. A shelf's name opens all of it. A file opens on its
 * own page; several are chosen by the mark on their pictures and set together.
 */
export function StudioHome(props: HomeProps) {
  return (
    <Flow>
      <Home {...props} />
    </Flow>
  );
}

const STANDS = [[null, "All"], ...Object.entries(states)] as [State | null, string][];

function Home({ any, recent, shelves, album, filters, size, account }: HomeProps) {
  const { editable } = useFlow();
  const router = useRouter();
  const [chosen, setChosen] = useState<string[]>([]);
  const { search, words, navigate } = useListSearch(filters.q, (q) =>
    homeHref({ ...filters, q, page: 1 }),
  );
  const alone = filters.shelf ? shelves[0] : undefined;
  const pages = Math.ceil((album?.count ?? alone?.count ?? 0) / size);
  const toggle = (id: string) =>
    setChosen((was) => (was.includes(id) ? was.filter((x) => x !== id) : [...was, id]));
  const tile = (file: TeamFile) => (
    <MediaTile
      key={file.id}
      href={filePage(file.id)}
      artwork={<StudioPicture file={file} />}
      title={file.title}
      subtitle={
        file.state === "draft" && file.mime ? `Draft, ${lower(typeOf(file))}` : typeOf(file)
      }
      // What never arrived whole is not set with others, and what is put away is brought back first.
      onChoose={editable && readable(file) ? () => toggle(file.id) : undefined}
      chosen={chosen.length ? chosen.includes(file.id) : undefined}
    />
  );
  const folded = ({ file, album: held }: StudioItem<TeamFile>) =>
    held ? (
      <MediaTile
        key={held.id}
        href={homeHref({ album: held.id, state: filters.state })}
        artwork={<AlbumPicture album={held} />}
        title={held.title}
        subtitle={`Album, ${countOf(held.firsts, held.pieces)}`}
      />
    ) : (
      tile(file)
    );
  const loose = [...recent, ...shelves.flatMap((s) => s.items)].flatMap((i) =>
    i.album ? [] : [i.file],
  );
  const inView = [
    ...new Map((album?.files ?? loose).filter(readable).map((a) => [a.id, a])).values(),
  ];
  const styles = [...new Set(album?.files.map((a) => a.style))];
  // Beside one shelf alone the newest would be that shelf over again.
  const newest = !filters.q && shelves.length > 1 ? recent : [];
  const inside = album?.title ?? (filters.shelf ? shelfNames[filters.shelf] : null);
  return (
    <FlowBody
      trail={
        inside ? (
          <BarTrail
            steps={[
              {
                label: "Studio",
                href: homeHref({ ...filters, shelf: null, album: null, page: 1 }),
              },
              { label: inside },
            ]}
          />
        ) : null
      }
    >
      {album ? (
        <FlowName
          within
          label="Album"
          value={album.title}
          save={(title) => renameAlbum(album.id, title)}
        />
      ) : null}
      {editable && !filters.shelf ? (
        <AddFiles account={account} album={album?.id ?? null} onPart={setChosen} />
      ) : null}
      {any ? (
        // One line: what is looked for at its start, and where that stands at its end.
        <div className="flex flex-wrap items-center justify-between gap-sm">
          {album
            ? null
            : search(
                filters.shelf ? `Search ${lower(shelfNames[filters.shelf])}` : "Search Studio",
              )}
          <Segmented size="large" aria-label="Where they stand">
            {STANDS.map(([state, label]) => (
              <SegmentedItem
                key={label}
                as="button"
                selected={filters.state === state}
                onClick={() => {
                  setChosen([]);
                  navigate(homeHref({ ...filters, q: words, state, page: 1 }));
                }}
              >
                {label}
              </SegmentedItem>
            ))}
          </Segmented>
        </div>
      ) : null}
      {newest.length ? (
        <FlowPart title="Recent">
          <Shelf label="Recent">{newest.map(folded)}</Shelf>
        </FlowPart>
      ) : null}
      {album ? (
        // Each style by itself, so all of one is seen, and chosen, together.
        styles.map((style) => {
          const run = (
            <Grid key={style} base={2} cols={3} lg={4} spacing="md">
              {album.files.filter((a) => a.style === style).map(tile)}
            </Grid>
          );
          return styles.length > 1 ? (
            <FlowPart key={style} title={style || "Other"}>
              {run}
            </FlowPart>
          ) : (
            run
          );
        })
      ) : alone ? (
        <FlowPart title={shelfNames[alone.shelf]}>
          <Grid base={2} cols={3} lg={4} spacing="md">
            {alone.items.map(folded)}
          </Grid>
        </FlowPart>
      ) : (
        shelves.map(({ shelf, items }) => (
          <FlowPart
            key={shelf}
            title={shelfNames[shelf]}
            href={homeHref({ ...filters, shelf, page: 1 })}
          >
            <Shelf label={shelfNames[shelf]}>{items.map(folded)}</Shelf>
          </FlowPart>
        ))
      )}
      {shelves.length || album?.files.length ? null : (
        <EmptyState>{any ? "Nothing here matches." : "Nothing is added yet."}</EmptyState>
      )}
      {pages > 1 ? (
        <Pagination
          page={filters.page}
          pages={pages}
          previous={filters.page > 1 ? homeHref({ ...filters, page: filters.page - 1 }) : null}
          next={filters.page < pages ? homeHref({ ...filters, page: filters.page + 1 }) : null}
        />
      ) : null}
      {chosen.length ? (
        <FlowFoot label="Chosen files">
          <Text as="span" font="label" aria-live="polite">
            {chosen.length > MOST_TOGETHER
              ? `${chosen.length} chosen, ${MOST_TOGETHER} at most`
              : `${chosen.length} chosen`}
          </Text>
          <Spacer />
          <Button onClick={() => setChosen([])}>Cancel</Button>
          {inView.some((a) => !chosen.includes(a.id)) ? (
            <Button
              onClick={() => setChosen([...new Set([...chosen, ...inView.map((a) => a.id)])])}
            >
              Choose all
            </Button>
          ) : null}
          <Button
            variant="primary"
            disabled={chosen.length > MOST_TOGETHER}
            onClick={() => {
              const [first] = chosen;
              if (first) router.push(chosen.length === 1 ? filePage(first) : setPage(chosen));
            }}
          >
            Edit
          </Button>
        </FlowFoot>
      ) : null}
    </FlowBody>
  );
}

const lower = (s: string) => s.toLowerCase();

/**
 * Files chosen or dropped here, each sent in turn and kept as a draft. One opens on its page and
 * several open together, to be said what they are at once.
 */
function AddFiles({
  account,
  album,
  onPart,
}: {
  account: string;
  /** The album they are added to, each with the number its name gives it. */
  album: string | null;
  /** Some arrived and some did not: those that did are chosen here, and the rest are named. */
  onPart: (ids: string[]) => void;
}) {
  const { say } = useFlow();
  const router = useRouter();
  const [now, setNow] = useState<string | null>(null);
  useUnsaved(now !== null);

  const bring = async (files: File[]) => {
    const sent: string[] = [];
    const names: string[] = [];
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
        names.push(file.name);
      } catch (error) {
        failed.push(`${file.name}: ${error instanceof Error ? error.message : "Not sent."}`);
      }
    }
    if (album && sent.length) {
      const places = placesOf(names);
      const kept = sent.map((id, i) => ({ id, patch: { album, place: places[i] ?? null } }));
      for (let i = 0; i < kept.length; i += MOST_TOGETHER) {
        const why = await tried(saveFiles(kept.slice(i, i + MOST_TOGETHER)));
        if (why) failed.push(why);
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
      note={now ?? "Pictures, video, audio, PDF or ZIP, at most 4 GB each."}
      action="Add files"
      busy={now !== null}
      accept={accept}
      multiple
      bring={(files) => void bring(files)}
    />
  );
}
