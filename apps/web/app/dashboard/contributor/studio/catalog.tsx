"use client";

import {
  Artwork,
  Button,
  EmptyState,
  Grid,
  HStack,
  MediaTile,
  SearchField,
  Segmented,
  SegmentedItem,
  Select,
  Text,
  VStack,
} from "@ws/ui";
import { useEffect, useState } from "react";
import { browserAuth } from "../../../../lib/auth/client";
import { useEditAccess } from "../../_frame/edit-access";
import { FlowBody, FlowPart, FlowRow, FlowRows, useRecording } from "../../_frame/flow";
import { UploadCard } from "../../_frame/flow/upload-card";
import { useUnsaved } from "../../_frame/unsaved";
import { Editor } from "./editor";
import { type Asset, accept, BUCKET, fileInfo, media, states } from "./studio";
import { transfer } from "./transfer";

const size = 24;
export function Catalog({ account }: { account: string }) {
  const editable = useEditAccess();
  const [gallery, setGallery] = useState(false);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [asset, setAsset] = useState<Asset | null>(null);
  const [query, setQuery] = useState("");
  const [medium, setMedium] = useState("");
  const [state, setState] = useState("");
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ rows: Asset[]; count: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [progress, setProgress] = useState("");
  const [messages, setMessages] = useState<string[]>([]);
  useUnsaved(!!progress);
  function reload() {
    setRevision((n) => n + 1);
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: Revision refreshes the current slice after writes.
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    setResult(null);
    const timer = setTimeout(
      async () => {
        let request = browserAuth().rpc(
          "search_studio_assets",
          { p_query: query.trim() },
          { count: "exact" },
        );
        if (medium === "archives") request = request.eq("archival", true);
        else if (medium) request = request.eq("medium", medium);
        if (state === "pending") request = request.is("mime", null).eq("state", "draft");
        else if (state) request = request.eq("state", state);
        const { data, count, error } = await request
          .order("updated_at", { ascending: false })
          .order("id")
          .range(page * size, (page + 1) * size - 1)
          .abortSignal(controller.signal);
        if (controller.signal.aborted) return;
        if (error) setFailed(true);
        else if (!data.length && page > 0) setPage(page - 1);
        else setResult({ rows: data, count: count ?? 0 });
      },
      query ? 240 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [page, medium, state, query, revision]);
  useEffect(() => {
    let active = true;
    const paths = result?.rows
      .filter(
        (a) =>
          a.mime?.startsWith("image/") ||
          a.mime?.startsWith("audio/") ||
          (gallery && a.mime?.startsWith("video/")),
      )
      .map((a) => a.id);
    if (paths?.length)
      void browserAuth()
        .storage.from(BUCKET)
        .createSignedUrls(paths, 900)
        .then(({ data }) => {
          if (active && data)
            setPreviews(
              Object.fromEntries(
                data.filter((f) => f.path && f.signedUrl).map((f) => [f.path, f.signedUrl]),
              ),
            );
        });
    return () => {
      active = false;
    };
  }, [result, gallery]);
  function reset() {
    setMedium("");
    setState("");
    setQuery("");
    setPage(0);
  }
  async function upload(files: File[], draft?: Asset) {
    setMessages([]);
    let succeeded = 0;
    for (const [index, file] of files.entries()) {
      const label = `${index + 1} of ${files.length} · ${file.name}`;
      const info = fileInfo(file.name, file.size);
      try {
        if ("error" in info) throw new Error(info.error);
        if (draft && (file.size !== draft.bytes || file.name !== draft.filename))
          throw new Error("Select the original file.");
        setProgress(label);
        await transfer(file, account, draft?.id, (p) => setProgress(`${label} · ${p}%`));
        succeeded++;
      } catch (error) {
        setMessages((prev) => [
          ...prev,
          `${file.name} · ${error instanceof Error ? error.message : "Upload failed."}`,
        ]);
      }
    }
    setProgress("");
    if (succeeded)
      setMessages((prev) => [
        ...prev,
        succeeded === 1 ? "One draft uploaded." : `${succeeded} drafts uploaded.`,
      ]);
    reset();
    reload();
  }
  return (
    <FlowBody>
      {editable ? (
        <VStack spacing="sm">
          <UploadCard
            title="New assets"
            action="Upload files"
            note="Choose images, video, audio, PDFs or ZIP files, or drop them here. Up to 4 GiB each."
            accept={accept}
            busy={!!progress}
            multiple
            bring={(files) => void upload(files)}
          />
          {progress || messages.length ? (
            <div role="status" className="break-words">
              {progress}
              {Array.from(new Set(messages)).map((m) => (
                <Text key={m} font="caption">
                  {m}
                </Text>
              ))}
            </div>
          ) : null}
        </VStack>
      ) : null}
      <FlowPart title="Catalog">
        <VStack spacing="sm">
          <SearchField
            aria-label="Search Studio"
            placeholder="Search titles, credits or tags"
            value={query}
            onChange={(v) => {
              setPage(0);
              setQuery(v);
            }}
          />
          <HStack spacing="xs" wrap>
            <Select
              aria-label="Medium"
              value={medium}
              onChange={(e) => {
                setPage(0);
                setMedium(e.target.value);
              }}
            >
              <option value="">All media</option>
              {Object.entries(media).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
              <option value="archives">From the archives</option>
            </Select>
            <Select
              aria-label="Status"
              value={state}
              onChange={(e) => {
                setPage(0);
                setState(e.target.value);
              }}
            >
              <option value="">All statuses</option>
              {Object.entries(states).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
              <option value="pending">Upload incomplete</option>
            </Select>
            {medium || state ? (
              <Button
                onClick={() => {
                  setState("");
                  setMedium("");
                  setPage(0);
                }}
              >
                Clear filters
              </Button>
            ) : null}
            <Segmented aria-label="Catalog view" className="ms-auto">
              {["List", "Gallery"].map((v, i) => (
                <SegmentedItem
                  key={v}
                  as="button"
                  selected={gallery === (i === 1)}
                  onClick={() => setGallery(i === 1)}
                >
                  {v}
                </SegmentedItem>
              ))}
            </Segmented>
          </HStack>
          {failed ? (
            <HStack>
              <Text>Could not load Studio.</Text>
              <Button onClick={reload}>Try again</Button>
            </HStack>
          ) : result ? (
            result.rows.length ? (
              <Results
                rows={result.rows}
                key={gallery ? "gallery" : "list"}
                gallery={gallery}
                previews={previews}
                open={setAsset}
              />
            ) : (
              <EmptyState>
                {query || medium || state ? "No matching files." : "No files yet."}
              </EmptyState>
            )
          ) : (
            <Text color="secondary">Loading files</Text>
          )}
          {result && result.count > size ? (
            <HStack className="justify-between">
              <Button disabled={!page} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <Text font="caption">
                {page + 1} of {Math.ceil(result.count / size)}
              </Text>
              <Button
                disabled={(page + 1) * size >= result.count}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </HStack>
          ) : null}
        </VStack>
      </FlowPart>
      {asset ? (
        <Editor
          key={asset.id}
          item={asset}
          close={() => setAsset(null)}
          saved={() => {
            setAsset(null);
            reload();
          }}
          resume={
            !progress && asset.uploaded_by === account
              ? (file) => {
                  setAsset(null);
                  void upload([file], asset);
                }
              : undefined
          }
        />
      ) : null}
    </FlowBody>
  );
}

function Results({
  rows,
  gallery,
  previews,
  open,
}: {
  rows: Asset[];
  gallery: boolean;
  previews: Record<string, string>;
  open: (a: Asset) => void;
}) {
  const { stop } = useRecording(null);
  useEffect(() => () => stop(), [stop]);
  function inspect(item: Asset) {
    stop();
    open(item);
  }
  const children = rows.map((item) => {
    const audio = item.mime?.startsWith("audio/");
    const url = previews[item.id] ?? null;
    const picture =
      gallery && url && item.mime?.startsWith("video/") ? (
        <video
          key={item.id}
          muted
          playsInline
          preload="metadata"
          className="aspect-square w-full rounded-card object-cover"
          src={`${url}#t=0.1`}
        />
      ) : (
        <Artwork
          key={item.id}
          size={gallery ? "fill" : "regular"}
          src={item.mime?.startsWith("image/") ? url : null}
          glyph={!!audio}
          seed={item.id}
        />
      );
    const note = [media[item.medium], item.kind, ...item.subjects.slice(0, 3)]
      .filter(Boolean)
      .join(" · ");
    const status = !item.mime && item.state === "draft" ? "Incomplete" : states[item.state];
    return gallery ? (
      <MediaTile
        key={item.id}
        onClick={() => inspect(item)}
        artwork={picture}
        title={item.title}
        subtitle={`${status} · ${note}`}
      />
    ) : (
      <FlowRow
        key={item.id}
        picture={picture}
        title={item.title}
        note={note}
        onOpen={() => inspect(item)}
        recording={audio && url ? { id: item.id, src: url } : null}
        actions={
          <Text font="caption" color="secondary">
            {status}
          </Text>
        }
      />
    );
  });
  return gallery ? (
    <Grid base={2} cols={3} lg={4} spacing="md">
      {children}
    </Grid>
  ) : (
    <FlowRows>{children}</FlowRows>
  );
}
