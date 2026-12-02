"use client";

import { PageSheetFooter } from "@ws/reader";
import {
  Button,
  ButtonLink,
  clock,
  EmptyState,
  Fact,
  Facts,
  HStack,
  Input,
  OptionList,
  OptionSwitch,
  Select,
  Text,
  TextArea,
  useToast,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { Failure } from "../../../../../components/failure";
import { NOT_SAVED_SHORT } from "../../../../../content/errors";
import { browserAuth } from "../../../../../lib/auth/client";
import {
  MUSIC_BUCKET,
  MUSIC_LARGEST,
  needsNote,
  PICTURE_TYPES,
  RIGHTS,
  TRACK_TYPES,
} from "../../../../../lib/music";
import { Labeled, Left, StepBar, StepButtons, useFlow } from "../../../_frame/compose";
import { createTrack, setTrackCover, setTrackFile, setTrackPublished } from "../actions";
import { trackSheet } from "../links";
import { recordingLength, typed } from "../upload-file";

const STEPS = [
  { id: "recording", title: "Recording" },
  { id: "details", title: "Details" },
  { id: "rights", title: "Rights" },
  { id: "review", title: "Review" },
] as const;

/** The artist choice that names a new one. */
const NEW = "new";

/** A file's name as a title to start from: its extension gone, its dashes and lines as spaces. */
const titleFrom = (name: string) =>
  name
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);

/** A file as the steps hold it once it is taken: itself, how it is sent, and a recording's length. */
interface Taken {
  file: File;
  type: string;
  ext: string;
  seconds?: number;
}

/**
 * A new track in four steps, so everything a track needs is given once and in order, where it
 * had been a title in a dialog and then eight more dialogs on its sheet. Recording: the file,
 * whose length is read and whose name starts the title, and a cover; either can wait. Details:
 * the title, who it is by (an artist here already or a new one named), its genre and the day it
 * came out. Rights: why it may be shared, the credit or license that reason asks for, and its
 * lyrics. Review: all of it read back, what is still missing said, and whether listeners hear it
 * at once, which the switch offers only when nothing is. Add makes the track in one save, sends
 * its files to its folder and opens its sheet; a file that could not be sent is said there, with
 * the track kept, since it can be added on the sheet.
 */
export function TrackComposer({
  done,
  artists,
  genres,
}: {
  /** Where Cancel goes: the Tracks list. */
  done: string;
  artists: ReadonlyArray<{ id: string; name: string }>;
  genres: ReadonlyArray<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const { toast, show } = useToast();
  const ids = useId();
  const audioInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const [recording, setRecording] = useState<Taken | null>(null);
  const [cover, setCover] = useState<Taken | null>(null);
  const [fileWhy, setFileWhy] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState(artists.length ? "" : NEW);
  const [artistName, setArtistName] = useState("");
  const [genre, setGenre] = useState("");
  const [released, setReleased] = useState("");
  const [rights, setRights] = useState("");
  const [rightsNote, setRightsNote] = useState("");
  const [lyrics, setLyrics] = useState("");
  const [publish, setPublish] = useState(false);
  const [stage, setStage] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const named = artist === NEW ? artistName.trim().length > 0 : artist !== "";
  const detailed = title.trim().length > 0 && named;
  const noted = !rights || !needsNote(rights) || rightsNote.trim().length > 0;
  // What still stands between the track and its listeners, as its sheet's switch asks.
  const lacking = [
    recording ? "" : "its recording",
    rights ? "" : "why it may be shared",
    rights && !noted ? "its credit or license" : "",
  ].filter(Boolean);
  const flow = useFlow(STEPS, {
    recording: true,
    details: detailed,
    rights: noted,
    review: detailed && noted,
  });
  const { step } = flow;

  const take = async (
    file: File | undefined,
    types: Readonly<Record<string, string>>,
    kind: "recording" | "cover",
  ) => {
    if (!file) return;
    setFileWhy(null);
    const t = typed(file, types);
    if (!t)
      return setFileWhy(
        `Not a ${kind} this can take: ${[...new Set(Object.values(types))].join(", ")}.`,
      );
    if (file.size > MUSIC_LARGEST) return setFileWhy("At most 50 MB.");
    if (kind === "cover") return setCover({ file, ...t });
    try {
      const seconds = await recordingLength(file);
      setRecording({ file, ...t, seconds });
      // The file's name starts the title, where none is written yet.
      setTitle((now) => now || titleFrom(file.name));
    } catch {
      setFileWhy("This recording could not be read.");
    }
  };

  /** Sends one file to the track's folder; its path, or null where it was not sent. */
  const send = async (track: string, taken: Taken) => {
    const path = `tracks/${track}/${crypto.randomUUID()}.${taken.ext}`;
    const { error } = await browserAuth().storage.from(MUSIC_BUCKET).upload(path, taken.file, {
      contentType: taken.type,
      cacheControl: "31536000",
      upsert: false,
    });
    return error ? null : path;
  };

  const add = () =>
    start(async () => {
      setStage("Adding the track");
      const made = await createTrack({
        title,
        artist: artist === NEW ? { name: artistName } : { id: artist },
        genre,
        released,
        rights,
        rightsNote,
        lyrics,
      }).catch(() => ({ error: NOT_SAVED_SHORT }));
      if ("error" in made) {
        setStage(null);
        return show(made.error, "danger");
      }
      // The track exists from here: whatever follows fails softly, onto its sheet, where each
      // file can be added again.
      const problems: string[] = [];
      let heard = false;
      if (recording) {
        setStage("Sending the recording");
        const path = await send(made.id, recording);
        const failed = path
          ? await setTrackFile(made.id, path, recording.seconds ?? 0).catch(() => NOT_SAVED_SHORT)
          : "not sent";
        if (failed) problems.push("its recording");
        else heard = true;
      }
      if (cover) {
        setStage("Sending the cover");
        const path = await send(made.id, cover);
        const failed = path
          ? await setTrackCover(made.id, path).catch(() => NOT_SAVED_SHORT)
          : "not sent";
        if (failed) problems.push("its cover");
      }
      if (publish && heard && !lacking.length) {
        setStage("Publishing");
        const failed = await setTrackPublished(made.id, true).catch(() => NOT_SAVED_SHORT);
        if (failed) problems.push("publishing it");
      }
      setStage(null);
      if (problems.length)
        show(`The track was added, but not ${problems.join(" or ")}. Add it here.`, "danger");
      router.push(trackSheet(made.id));
      router.refresh();
    });

  const artistLabel =
    artist === NEW ? artistName.trim() : (artists.find((a) => a.id === artist)?.name ?? "");
  return (
    <VStack spacing="lg">
      {toast}
      <StepBar steps={STEPS} step={step} open={flow.open} disabled={pending} onGo={flow.go} />

      {step === "recording" ? (
        <VStack spacing="lg">
          <VStack spacing="sm">
            <Text as="h2" font="heading">
              Recording
            </Text>
            {recording ? (
              <Facts label="Recording">
                <Fact name="File">{recording.file.name}</Fact>
                <Fact name="Length">{clock(Math.round(recording.seconds ?? 0))}</Fact>
              </Facts>
            ) : (
              <EmptyState
                action={<Button onClick={() => audioInput.current?.click()}>Choose a file</Button>}
              >
                An mp3, m4a or aac file, at most 50 MB. It can also be added later.
              </EmptyState>
            )}
            {recording ? (
              <HStack spacing="sm">
                <Button onClick={() => audioInput.current?.click()}>Choose another</Button>
                <Button onClick={() => setRecording(null)}>Remove</Button>
              </HStack>
            ) : null}
          </VStack>
          <VStack spacing="sm">
            <Text as="h2" font="heading">
              Cover
            </Text>
            {cover ? (
              <Facts label="Cover">
                <Fact name="File">{cover.file.name}</Fact>
              </Facts>
            ) : (
              <EmptyState
                action={
                  <Button onClick={() => coverInput.current?.click()}>Choose a picture</Button>
                }
              >
                A square picture reads best. Without one the track wears the stand-in.
              </EmptyState>
            )}
            {cover ? (
              <HStack spacing="sm">
                <Button onClick={() => coverInput.current?.click()}>Choose another</Button>
                <Button onClick={() => setCover(null)}>Remove</Button>
              </HStack>
            ) : null}
          </VStack>
          {fileWhy ? <Failure why={fileWhy} /> : null}
          <input
            ref={audioInput}
            type="file"
            hidden
            accept={[
              ...Object.keys(TRACK_TYPES),
              ...Object.values(TRACK_TYPES).map((e) => `.${e}`),
            ].join(",")}
            onChange={(e) => {
              void take(e.target.files?.[0], TRACK_TYPES, "recording");
              e.target.value = "";
            }}
          />
          <input
            ref={coverInput}
            type="file"
            hidden
            accept={[
              ...Object.keys(PICTURE_TYPES),
              ...Object.values(PICTURE_TYPES).map((e) => `.${e}`),
            ].join(",")}
            onChange={(e) => {
              void take(e.target.files?.[0], PICTURE_TYPES, "cover");
              e.target.value = "";
            }}
          />
        </VStack>
      ) : null}

      {step === "details" ? (
        <VStack spacing="md" width="sheet">
          <Labeled id={`${ids}-title`} label="Title">
            <Input
              id={`${ids}-title`}
              value={title}
              maxLength={200}
              disabled={pending}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Labeled>
          <Labeled id={`${ids}-artist`} label="Artist">
            <Select
              id={`${ids}-artist`}
              value={artist}
              disabled={pending}
              onChange={(e) => setArtist(e.target.value)}
            >
              {artists.length ? <option value="">Choose an artist</option> : null}
              {artists.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
              <option value={NEW}>A new artist</option>
            </Select>
          </Labeled>
          {artist === NEW ? (
            <Labeled id={`${ids}-artist-name`} label="The new artist's name">
              <Input
                id={`${ids}-artist-name`}
                value={artistName}
                maxLength={120}
                disabled={pending}
                onChange={(e) => setArtistName(e.target.value)}
              />
            </Labeled>
          ) : null}
          <Labeled id={`${ids}-genre`} label="Genre">
            <Select
              id={`${ids}-genre`}
              value={genre}
              disabled={pending}
              onChange={(e) => setGenre(e.target.value)}
            >
              <option value="">None</option>
              {genres.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          </Labeled>
          <Labeled id={`${ids}-released`} label="Released">
            <Input
              id={`${ids}-released`}
              type="date"
              value={released}
              disabled={pending}
              onChange={(e) => setReleased(e.target.value)}
            />
          </Labeled>
        </VStack>
      ) : null}

      {step === "rights" ? (
        <VStack spacing="md" width="sheet">
          <Labeled id={`${ids}-rights`} label="Why it may be shared">
            <Select
              id={`${ids}-rights`}
              value={rights}
              disabled={pending}
              onChange={(e) => setRights(e.target.value)}
            >
              <option value="">Not said yet</option>
              {RIGHTS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </Select>
          </Labeled>
          {rights && needsNote(rights) ? (
            <Labeled id={`${ids}-note`} label="Credit or license">
              <TextArea
                id={`${ids}-note`}
                rows={3}
                value={rightsNote}
                maxLength={1000}
                disabled={pending}
                onChange={(e) => setRightsNote(e.target.value)}
              />
              <Left value={rightsNote} max={1000} />
            </Labeled>
          ) : null}
          <Labeled id={`${ids}-lyrics`} label="Lyrics">
            <TextArea
              id={`${ids}-lyrics`}
              rows={8}
              value={lyrics}
              maxLength={20000}
              disabled={pending}
              onChange={(e) => setLyrics(e.target.value)}
            />
          </Labeled>
        </VStack>
      ) : null}

      {step === "review" ? (
        <VStack spacing="md">
          <Facts label="New track">
            <Fact name="Title">{title.trim()}</Fact>
            <Fact name="Artist">{artist === NEW ? `${artistLabel}, new` : artistLabel}</Fact>
            <Fact name="Genre">{genres.find((g) => g.id === genre)?.name ?? "None"}</Fact>
            <Fact name="Released">{released || "None"}</Fact>
            <Fact name="Recording">
              {recording ? (
                `${recording.file.name}, ${clock(Math.round(recording.seconds ?? 0))}`
              ) : (
                <Text as="span" font="subhead" color="danger">
                  None yet
                </Text>
              )}
            </Fact>
            <Fact name="Cover">{cover ? cover.file.name : "The stand-in"}</Fact>
            <Fact name="Why it may be shared">
              {RIGHTS.find((r) => r.value === rights)?.label ?? (
                <Text as="span" font="subhead" color="danger">
                  Not said yet
                </Text>
              )}
            </Fact>
            <Fact name="Lyrics">{lyrics.trim() ? "Given" : "None"}</Fact>
          </Facts>
          <OptionList aria-label="Publishing">
            <OptionSwitch
              title="Live"
              subtitle={
                lacking.length
                  ? `Still needs ${new Intl.ListFormat("en", { style: "long", type: "conjunction" }).format(lacking)}. It is added, not live.`
                  : "As soon as it is added."
              }
              checked={publish && !lacking.length}
              disabled={pending || lacking.length > 0}
              onChange={setPublish}
            />
          </OptionList>
        </VStack>
      ) : null}

      <PageSheetFooter>
        <Text as="span" font="caption" className="me-auto min-w-0" role="status">
          {stage ? `${stage}…` : ""}
        </Text>
        <StepButtons
          steps={flow}
          ready={flow.ready}
          pending={pending}
          cancel={<ButtonLink href={done}>Cancel</ButtonLink>}
        >
          <Button variant="primary" disabled={!flow.ready || pending} onClick={add}>
            Add track
          </Button>
        </StepButtons>
      </PageSheetFooter>
    </VStack>
  );
}
