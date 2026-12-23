"use client";

import { isResung as isOtherVoice, loudnessOf } from "@ws/db/contract";
import {
  ArrowGlyph,
  Artwork,
  Avatar,
  Button,
  ButtonLink,
  Card,
  CheckGlyph,
  ComposeGlyph,
  clock,
  DownloadGlyph,
  EyeGlyph,
  GlyphButton,
  HStack,
  InPlaceText,
  Line,
  PhotoGlyph,
  PickAdd,
  PickTile,
  PickTiles,
  Pill,
  PlusGlyph,
  RefreshGlyph,
  Segmented,
  SegmentedItem,
  Sheet,
  StarGlyph,
  StopGlyph,
  Text,
  ThinkingStar,
  TrashGlyph,
  Unfold,
  useToast,
  VStack,
  Waveform,
} from "@ws/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { tried } from "../../../../lib/dashboard/refusals";
import { longDay } from "../../../../lib/format";
import { needsNote, RIGHTS, saveHref, trackHref } from "../../../../lib/music";
import {
  Flow,
  FlowBody,
  FlowHead,
  type FlowLine,
  FlowName,
  FlowPicture,
  FlowProgress,
  FlowText,
  type FlowWord,
  namesOf,
  useFlow,
} from "../../_frame/flow";
import { PublicPage } from "../../_frame/public-page";
import { RemoveDialog, RemoveRecord } from "../../_frame/remove-record";
import {
  chooseTake,
  dropDraft,
  keepRecorded,
  letGo,
  makeLive,
  remake,
  removeCover,
  removeTrack,
  request,
  setBy,
  setDraftWords,
  setFeatured,
  setHeard,
  setPart,
  setTrack,
  setTrackCover,
  setTrackFile,
  setTrackWords,
  stopMaking,
} from "./actions";
import { AllParts } from "./all-parts";
import { musicHome } from "./links";
import {
  directionOf,
  FREESTYLE,
  failedOf,
  gapOf,
  isLive,
  isRunning,
  type LineChange,
  lineBack,
  lineSaid,
  linesChanged,
  type Month,
  makingOf,
  newsOf,
  passageOf,
  renamedIn,
  type Score,
  stagesOf,
  sungAlike,
  sungBy,
  unchangedOf,
  wordsOf,
} from "./music";
import { Follows, KeptStart, PartLength, PlayPart, TakePart } from "./part";
import type { ArtistLine, GenreLine, Piece, SoundLine, Take, TrackRecord } from "./reads";
import { EditTake, lyricsOf, settingsOf } from "./settings";
import { accepting, PICTURES, RECORDINGS, recordingLength, refusal, sendFile } from "./upload";
import { useFailure } from "./use-failure";
import { TakeWave } from "./wave";

interface TrackProps {
  track: TrackRecord;
  artists: ArtistLine[];
  genres: GenreLine[];
  sounds: SoundLine[];
  month: Month;
}

/** What the Line is pointed at, where it is not the whole track. */
type Pointed = { part: number } | "cover" | null;

/** A right as the sentence says it, after "filed under Reggae,". */
const RIGHT_SAID: Record<string, string> = {
  original: "their own work",
  permission: "shared with permission",
  licensed: "licensed",
  public_domain: "in the public domain",
};

/**
 * One track: its cover, name and what it is as a sentence, the act that makes it live, and beneath
 * them its takes and its lyrics. The Line changes how it is made, the whole of it or the part or
 * the cover pointed at; a track someone brought has nothing to be made, so the Line comes only to
 * ask or to draw its cover.
 */
export function TrackPage(props: TrackProps) {
  const { track } = props;
  const { piece } = track;
  const [pointed, setPointed] = useState<Pointed>(null);
  // Which take a live track's page shows before a person uses it in place of the one heard.
  const [trying, setTrying] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const takes = piece?.takes ?? [];
  const chosen =
    takes.find((t) => t.id === trying) ?? takes.find((t) => t.id === piece?.take) ?? takes[0];
  // A take just recorded is the one to hear, though a live track's listeners keep theirs until it is
  // used. One brought back by Undo was here before, and settings being typed are not taken away.
  const newest = piece?.takes[0]?.id;
  const met = useRef(new Set(takes.map((t) => t.id)));
  useEffect(() => {
    if (!newest || met.current.has(newest)) return;
    met.current.add(newest);
    if (!editing) setTrying(newest);
  }, [newest, editing]);
  const part = pointed && pointed !== "cover" && chosen?.parts[pointed.part] ? pointed.part : null;

  // A draft that could not be written leaves nothing to press, so the Line asks for it again.
  const failed = failedOf(track.jobs);
  const unwritten =
    failed && failed.kind !== "take" ? (failed as TrackRecord["jobs"][number]) : null;

  // A draft opens to be read as it is written. One put back as it was, after a recording that failed,
  // waits to be opened, and so does one there when the page is.
  const [reading, setReading] = useState(false);
  // Parts changed one after another in the parts sheet are read together, once it is closed.
  const [whole, setWhole] = useState(false);
  const gathering = useRef(whole);
  gathering.current = whole;
  const written = piece?.draft ? JSON.stringify(piece.draft) : null;
  const before = useRef({ written, last: written });
  // Written again from the sheet, the draft stays in sight until the new one takes its place.
  const writing = track.jobs.find((j) => isLive(j) && j.kind === "score");
  const stood = useRef(piece?.draft ?? null);
  if (piece?.draft) stood.current = piece.draft;
  const draft = piece?.draft ?? (reading && writing ? stood.current : null);
  useEffect(() => {
    const was = before.current;
    if (written && !was.written && written !== was.last && !gathering.current) setReading(true);
    if (!written && !writing) setReading(false);
    before.current = { written, last: written ?? was.last };
  }, [written, writing]);

  // One recording at a time: a second press while one is made would pay for another.
  const making = track.jobs.some((j) => isLive(j) && j.kind !== "cover");

  const edit = (on: boolean) => {
    setPointed(null);
    setEditing(on);
  };

  let line: FlowLine | undefined;
  if (pointed === "cover")
    line = {
      label: "What the cover should show",
      placeholder: track.covers.length ? "Describe another cover" : "What should the picture show?",
      about: { label: "The cover", onClear: () => setPointed(null) },
      // With covers to choose from, a press on its own read as the way to choose one, and drew another.
      whenEmpty: track.covers.length ? undefined : "Draw a cover",
      icon: <PhotoGlyph aria-hidden />,
      send: (note) => request(track.id, { kind: "cover", note }),
    };
  // A take open to be changed, or a draft, is where what to change is said.
  else if (piece && !editing && !piece.draft)
    line = {
      label: part === null ? "What to change in the track" : "What to change in this part",
      placeholder: part !== null ? "What should change here?" : "Say what to change",
      ...(part !== null && chosen
        ? {
            about: {
              label: chosen.parts[part]?.name ?? "",
              onClear: () => setPointed(null),
            },
          }
        : {
            icon: unwritten ? <RefreshGlyph aria-hidden /> : <PlusGlyph aria-hidden />,
            whenEmpty: unwritten
              ? "Try again"
              : takes.length && !making
                ? "Another take"
                : undefined,
          }),
      send: async (said) => {
        const name = renamedIn(said);
        if (name) return setTrack(track.id, "title", name);
        if (said) {
          // Names repeat among the parts, so the one meant is numbered too.
          const only = part === null ? "" : `Only part ${part + 1}, ${chosen?.parts[part]?.name}: `;
          const why = await request(track.id, {
            kind: "score",
            note: `${only}${said}`,
            from: chosen?.id,
          });
          if (!why) setPointed(null);
          return why;
        }
        if (unwritten) return request(track.id, { kind: "score", note: unwritten.note });
        // Another take is of the one in view, and sings the lyrics as they stand, changed or not.
        return chosen && isResung(track, chosen)
          ? resing(track, piece, chosen)
          : request(track.id, { kind: "take", again: chosen?.id });
      },
    };

  return (
    <Flow line={line} live={track.jobs.some(isLive)}>
      <FlowBody>
        <Head
          {...props}
          chosen={chosen}
          pointed={pointed}
          setPointed={setPointed}
          onEdit={() => edit(true)}
        />
        {piece ? (
          <Takes
            {...props}
            chosen={chosen}
            part={part}
            editing={editing}
            onEdit={edit}
            onRead={() => setReading(true)}
            whole={whole}
            onWhole={setWhole}
            onPart={(i) => {
              setEditing(false);
              setPointed(i === null ? null : { part: i });
            }}
            onChoose={(take) => {
              setPointed(null);
              setTrying(take);
            }}
          />
        ) : (
          <OwnRecording track={track} />
        )}
        {/* A draft holds its own, a part at a time. */}
        {draft ? (
          <DraftSheet
            open={reading}
            onClose={() => setReading(false)}
            track={track}
            score={draft}
            from={chosen}
            writing={
              writing ? writing.note || (piece?.given ? "Fitting it to the lyrics" : "") : null
            }
            failed={unwritten ? { note: unwritten.note, why: newsOf(unwritten, Date.now()) } : null}
          />
        ) : (
          <Lyrics track={track} chosen={chosen} editing={editing} />
        )}
      </FlowBody>
    </Flow>
  );
}

/** The words of a track's sentence, each with its choices or its question. */
function wordsFor({
  track,
  artists,
  genres,
  onEdit,
}: TrackProps & { onEdit: () => void }): Array<string | FlowWord> {
  const { piece } = track;
  const set = (fact: string) => (v: string) => setTrack(track.id, fact, v);
  const day = new Date();
  const ago = (days: number) => {
    const d = new Date(day.getTime() - days * 86_400_000);
    return d.toISOString().slice(0, 10);
  };

  const by: FlowWord = {
    key: "by",
    text: track.artists.length ? namesOf(track.artists.map((a) => a.name)) : "who is it by",
    missing: !track.artists.length,
    value: track.artists.length === 1 ? track.artists[0]?.id : undefined,
    choices: artists.map((a) => ({
      value: a.id,
      label: a.name,
      picture: <Avatar name={a.name} src={a.picture} size="fill" />,
    })),
    ask: { prompt: "Who is it by?", more: "Someone else" },
    // Several names said at once are credited in the order they are said.
    save: async (v, said) => {
      if (!said) return setBy(track.id, [v]);
      const names = v.split(/\s*(?:,|&|\band\b)\s*/iu).filter(Boolean);
      const known = names.map((n) => artists.find((a) => a.name.toLowerCase() === n.toLowerCase()));
      return known.length > 1 && known.every(Boolean)
        ? setBy(
            track.id,
            known.map((a) => (a as ArtistLine).id),
          )
        : setBy(track.id, { name: v });
    },
  };
  const genre: FlowWord = {
    key: "genre",
    text: track.genre?.name ?? "choose a genre",
    // Listeners browse by genre, so it is asked for, though a track may go live without one.
    missing: !track.genre,
    value: track.genre?.id,
    choices: genres.map((g) => ({ value: g.id, label: g.name })),
    save: set("genre"),
  };
  const date: FlowWord = {
    key: "date",
    text: track.released ? longDay(track.released) : "which day",
    value: track.released ?? undefined,
    choices: [
      { value: ago(0), label: "Today" },
      { value: ago(1), label: "Yesterday" },
    ],
    ask: {
      prompt: "Which day did it come out?",
      value: track.released ? longDay(track.released) : "",
      more: "Another day",
    },
    save: set("released"),
  };
  const out =
    track.live || track.released
      ? [track.live ? " Live, out since " : " Out since ", date, "."]
      : [" Not live yet."];

  if (piece) {
    // How it is made is changed in one place, with all it is made with in sight.
    const making = track.jobs.some((j) => isLive(j) && j.kind !== "cover");
    const made = (key: string, text: string): FlowWord => ({
      key,
      text,
      still: making,
      opens: onEdit,
    });
    const sound = made("sound", piece.sound?.name ?? FREESTYLE);
    const passage = piece.from ? passageOf(piece.from, piece.to) : null;
    const verses = made("verses", `Sura ${passage}`);
    const sung = made("sung", piece.sung ? `with ${sungBy(piece.voice)}` : "instrumental");
    return [
      "By ",
      by,
      piece.sound ? ", after " : ", in ",
      sound,
      ...(passage ? [", from ", verses] : []),
      ...(piece.sung === null ? [] : [", ", sung]),
      ...(track.genre ? [". Filed under ", genre] : [", ", genre]),
      ".",
      ...out,
    ];
  }

  const why: FlowWord = {
    key: "why",
    text: track.rights ? (RIGHT_SAID[track.rights] ?? "") : "why we may share it",
    missing: !track.rights,
    value: track.rights ?? undefined,
    choices: RIGHTS.map((r) => ({
      value: r.value,
      label: `${RIGHT_SAID[r.value]?.[0]?.toUpperCase()}${RIGHT_SAID[r.value]?.slice(1)}`,
    })),
    save: set("rights"),
  };
  const note: FlowWord = {
    key: "note",
    text: track.note || (track.rights === "licensed" ? "which license" : "who gave it"),
    missing: !track.note,
    ask: {
      prompt:
        track.rights === "licensed"
          ? "Which license, and whose?"
          : "Who gave permission, and when?",
      value: track.note,
    },
    save: set("note"),
  };
  return [
    "By ",
    by,
    track.genre ? ", filed under " : ", ",
    genre,
    ", ",
    why,
    ...(needsNote(track.rights) ? [" (", note, ")"] : []),
    ".",
    ...out,
  ];
}

function Head({
  chosen,
  pointed,
  setPointed,
  ...props
}: TrackProps & {
  onEdit: () => void;
  chosen: Take | undefined;
  pointed: Pointed;
  setPointed: (to: Pointed) => void;
}) {
  const { track } = props;
  const { piece } = track;
  const { editable, run, need, open, close } = useFlow();
  const [busy, setBusy] = useState(false);
  const gap = gapOf({
    studio: piece !== null,
    heard: track.src !== null,
    artists: track.artists.length,
    rights: track.rights,
    note: track.note,
    takes: piece?.takes.length ?? 0,
  });
  const drawing = track.jobs.some((j) => isLive(j) && j.kind === "cover");
  const covers = pointed === "cover" && !open;
  // One thing is open at a time: a word's choices put the covers away, and closing them brings
  // nothing back.
  useEffect(() => {
    if (open && pointed === "cover") setPointed(null);
  }, [open, pointed, setPointed]);
  const artwork = (
    <Artwork
      src={track.artwork}
      seed={track.id}
      size="fill"
      drawing={piece?.sound?.drawing}
      making={drawing}
    />
  );
  const act = async (
    save: Promise<string | null>,
    said: string,
    undo?: () => Promise<string | null>,
  ) => {
    setBusy(true);
    const kept = await run(save, said, undo);
    setBusy(false);
    return kept;
  };
  const remove = (
    <RemoveRecord
      label="Remove track"
      brief="Remove"
      note={
        track.live
          ? "Listeners no longer hear it. This cannot be undone."
          : "This cannot be undone."
      }
      remove={() => removeTrack(track.id)}
      back={musicHome}
      size="large"
    />
  );
  return (
    <VStack spacing="lg">
      <FlowHead
        picture={
          <FlowPicture
            label="Change the cover"
            open={covers}
            onPress={() => {
              close();
              setPointed(covers ? null : "cover");
            }}
          >
            {artwork}
          </FlowPicture>
        }
        name={
          <FlowName
            label="Title"
            value={track.title}
            save={(v) => setTrack(track.id, "title", v)}
          />
        }
        parts={wordsFor(props)}
        acts={
          track.live ? (
            <>
              {editable ? (
                <>
                  <Button
                    size="large"
                    disabled={busy}
                    onClick={() =>
                      void act(setHeard(track.id, false), "Taken down", () =>
                        setHeard(track.id, true, track.featured),
                      )
                    }
                  >
                    Take down
                  </Button>
                  {remove}
                  <GlyphButton
                    aria-label="Featured"
                    title={track.featured ? "Featured" : "Feature"}
                    aria-pressed={track.featured}
                    disabled={busy}
                    className="size-hit"
                    onClick={() =>
                      void act(
                        setFeatured(track.id, !track.featured),
                        track.featured ? "No longer featured" : "Featured",
                      )
                    }
                  >
                    <StarGlyph
                      aria-hidden
                      filled={track.featured}
                      {...(track.featured ? { color: "accent" as const } : {})}
                    />
                  </GlyphButton>
                </>
              ) : null}
              {/* A row of its own beneath what is done to the track, as it only leads to it. */}
              <div className="basis-full">
                <OpenTrack track={track} />
              </div>
            </>
          ) : !editable ? null : (
            <>
              <Button
                size="large"
                variant="primary"
                disabled={busy || gap === "recording"}
                onClick={() => {
                  if (gap) return need(gap);
                  void act(makeLive(track.id, chosen?.id ?? null), `${track.title} is live`, () =>
                    setHeard(track.id, false),
                  );
                }}
              >
                Make live
              </Button>
              {remove}
            </>
          )
        }
      />
      {covers ? <Covers track={track} /> : null}
    </VStack>
  );
}

/** The covers drawn for a track, the one it shows chosen, and the way to bring a picture. */
function Covers({ track }: { track: TrackRecord }) {
  const { editable, run, say } = useFlow();
  const file = useRef<HTMLInputElement>(null);
  // The cover asked about stays while its question lowers.
  const [going, setGoing] = useState<TrackRecord["covers"][number] | null>(null);
  const [asked, setAsked] = useState(false);
  const bring = async (picture: File) => {
    const why = refusal(picture, PICTURES);
    if (why) return say(why, "danger");
    await run(
      (async () => {
        const sent = await sendFile(`tracks/${track.id}`, picture, PICTURES);
        return "error" in sent ? sent.error : setTrackCover(track.id, sent.path);
      })(),
      "The cover is changed",
      () => setTrackCover(track.id, track.cover ?? ""),
    );
  };
  // A picture someone brought is not among those drawn, so it stands first while it is shown.
  const brought = track.cover && !track.covers.some((c) => c.path === track.cover);
  const wear = (path: string) =>
    path === (track.cover ?? "")
      ? undefined
      : void run(setTrackCover(track.id, path), "The cover is changed", () =>
          setTrackCover(track.id, track.cover ?? ""),
        );
  return (
    <div className="enter">
      <PickTiles label="Covers">
        {/* First, so a row of many covers never puts it out of sight. */}
        <PickAdd label="Add picture" onSelect={() => file.current?.click()} />
        {brought ? (
          <PickTile
            label="Added"
            selected
            onSelect={() => {}}
            picture={<Artwork src={track.artwork} seed={track.id} size="fill" />}
          />
        ) : null}
        {track.covers.map((c, i) => (
          <PickTile
            key={c.id}
            label={i === 0 ? "Latest" : `${track.covers.length - i}`}
            selected={c.path === track.cover}
            onSelect={() => wear(c.path)}
            picture={<Artwork src={c.src} seed={track.id} size="fill" />}
            // The one it wears stays until another is chosen.
            action={
              editable && c.path !== track.cover ? (
                <GlyphButton
                  variant="glass"
                  aria-label="Remove cover"
                  title="Remove"
                  onClick={() => {
                    setGoing(c);
                    setAsked(true);
                  }}
                >
                  <TrashGlyph />
                </GlyphButton>
              ) : undefined
            }
          />
        ))}
        {track.covers.length || track.cover ? (
          <PickTile
            label="Plain"
            selected={!track.cover}
            onSelect={() => wear("")}
            picture={<Artwork seed={track.id} size="fill" drawing={track.piece?.sound?.drawing} />}
          />
        ) : null}
      </PickTiles>
      {going ? (
        <RemoveDialog
          open={asked}
          onClose={() => setAsked(false)}
          title="Remove cover"
          note="This cannot be undone."
          remove={() => removeCover(going.id)}
          onRemoved={() => {
            setAsked(false);
            say("The cover is removed");
          }}
        />
      ) : null}
      <input
        ref={file}
        type="file"
        hidden
        accept={accepting(PICTURES)}
        onChange={(e) => {
          const picture = e.target.files?.[0];
          e.target.value = "";
          if (picture) void bring(picture);
        }}
      />
    </div>
  );
}

/** What it is being made with, before there is an idea to tell. */
const withWhat = (piece: Piece) =>
  [
    piece.sound ? `After ${piece.sound.name}` : FREESTYLE,
    piece.sung === null ? null : piece.sung ? "with vocals" : "instrumental",
    piece.given ? `singing \u201c${piece.given.split("\n")[0]}\u201d` : null,
  ]
    .filter(Boolean)
    .join(", ");

/** What the studio has recorded, the chosen take large, and what is being made. */
function Takes({
  track,
  month,
  sounds,
  chosen,
  part,
  editing,
  onEdit,
  onRead,
  whole,
  onWhole,
  onPart,
  onChoose,
}: TrackProps & {
  chosen: Take | undefined;
  part: number | null;
  editing: boolean;
  onEdit: (on: boolean) => void;
  onRead: () => void;
  /** Whether every part is open to be read. */
  whole: boolean;
  onWhole: (open: boolean) => void;
  onPart: (part: number | null) => void;
  onChoose: (take: string | null) => void;
}) {
  const { editable, run } = useFlow();
  const { piece } = track;
  useFailure(
    track.jobs,
    piece && !piece.draft && piece.takes.length
      ? "To record a part again, press it on the timeline."
      : null,
  );
  // The part last pointed at stays to be seen folding away.
  const last = useRef(0);
  if (part !== null) last.current = part;
  if (!piece) return null;
  const making = makingOf(track.jobs, month);
  const waits = track.jobs.some((j) => j.status === "queued" && j.kind !== "cover");
  const stages = stagesOf(track.jobs);
  // Once it is written, what it will be is said while it is recorded.
  const recording = track.jobs.some((j) => isRunning(j) && j.kind === "take");
  const asked = track.jobs.find((j) => isLive(j) && j.kind !== "cover")?.note;
  const heard = track.live && chosen?.id === piece.take;
  // The take listeners hear, or will: said of it whether it is open or stands small beside another.
  const mark = (
    <>
      <CheckGlyph aria-hidden filled color="success" />
      Selected version
    </>
  );
  const selected = track.live ? (
    <ButtonLink href={trackHref(track.slug)} target="_blank" rel="noreferrer">
      {mark}
    </ButtonLink>
  ) : piece.takes.length > 1 ? (
    <Pill>{mark}</Pill>
  ) : null;
  // A draft in other parts than the take's has none of them to point at.
  const pointable = editable && !making && (!piece.draft || !!chosen?.changes);
  return (
    <VStack as="section" spacing="md" aria-label="Takes">
      {making && stages ? (
        <FlowProgress
          title={stages.title ?? making}
          note={
            track.stalled
              ? "Nothing has started: the studio may not be running."
              : asked || (recording ? piece.idea : withWhat(piece))
          }
          since={stages.since}
          stages={stages.stages}
          act={
            waits && editable ? (
              <Button onClick={() => void run(stopMaking(track.id), "What was waiting is stopped")}>
                <StopGlyph aria-hidden />
                Stop
              </Button>
            ) : null
          }
        >
          {stages.since ? <Waveform peaks={[]} duration={0} label={making} making /> : null}
        </FlowProgress>
      ) : null}
      {editing ? (
        <EditTake
          key={chosen?.id}
          track={track}
          piece={piece}
          take={chosen}
          sounds={sounds}
          onDone={() => onEdit(false)}
        />
      ) : null}
      {piece.draft && !editing ? (
        <Card aria-label="Draft" className="enter">
          <HStack spacing="md" wrap>
            <VStack className="min-w-0 flex-1">
              <Text as="h2" font="heading">
                Draft
              </Text>
              <Text font="subhead" color="secondary">
                {draftSaid(piece.draft, chosen)}
              </Text>
            </VStack>
            <Button
              size="large"
              // Until there is a take to make live, the draft is what leads.
              variant={piece.takes.length ? "bordered" : "primary"}
              onClick={onRead}
            >
              <EyeGlyph aria-hidden />
              Review draft
            </Button>
          </HStack>
        </Card>
      ) : null}
      {/* The selected version stands first, whatever was made since; the rest are the newest first. */}
      {piece.takes
        .toSorted((a, b) => Number(b.id === piece.take) - Number(a.id === piece.take))
        .map((t) =>
          t.id === chosen?.id ? (
            <Card key={t.id}>
              <TakeWave
                take={t}
                title={track.title}
                large
                part={part}
                onPart={pointable ? onPart : undefined}
                // Beside the one selected, a newer take open to be heard is easily taken for it.
                mark={
                  t.id === piece.take ? (
                    selected
                  ) : track.live ? (
                    <Pill>{t.id === piece.takes[0]?.id ? "Newest, not live" : "Not live"}</Pill>
                  ) : null
                }
              >
                {/* Listeners hear a live track's own take until another is used in its place. */}
                {editable && track.live && !heard ? (
                  <Button
                    onClick={() =>
                      void run(makeLive(track.id, t.id), "Listeners now hear this take", () =>
                        makeLive(track.id, piece.take),
                      )
                    }
                  >
                    <ArrowGlyph aria-hidden className="-rotate-90" />
                    Use this take
                  </Button>
                ) : null}
                <AllParts
                  track={track.id}
                  title={track.title}
                  piece={piece}
                  take={t}
                  changeable={pointable && !editing}
                  open={whole}
                  onOpen={onWhole}
                  onRead={onRead}
                />
                {editable && !making && !editing ? (
                  <Button onClick={() => onEdit(true)}>
                    <ComposeGlyph aria-hidden />
                    New take
                  </Button>
                ) : null}
                <SaveRecording src={t.src} title={track.title} />
                {editable && piece.takes.length > 1 && !heard ? (
                  <Button
                    destructive
                    onClick={() => {
                      onChoose(null);
                      void run(letGo(t.id, true), "Take let go", () => letGo(t.id, false));
                    }}
                  >
                    <TrashGlyph aria-hidden />
                    Let go
                  </Button>
                ) : null}
              </TakeWave>
              <Unfold open={pointable && part !== null}>
                <TakePart
                  track={track}
                  piece={piece}
                  take={t}
                  at={last.current}
                  onDrafted={onRead}
                />
              </Unfold>
            </Card>
          ) : t.id === piece.take ? (
            <Card key={t.id}>
              <TakeWave take={t} title={track.title} mark={selected}>
                <Button onClick={() => onChoose(t.id)}>
                  <EyeGlyph aria-hidden />
                  View
                </Button>
              </TakeWave>
            </Card>
          ) : (
            <TakeWave key={t.id} take={t} title={track.title}>
              {editable ? (
                <Button
                  onClick={() => {
                    onChoose(t.id);
                    // A track not yet live goes by the take chosen, and by the next one made; a live
                    // one keeps what is heard.
                    if (!track.live)
                      void run(chooseTake(track.id, t.id)).then(() => onChoose(null));
                  }}
                >
                  {/* On a live track this only opens it; Use this take changes what is heard. */}
                  {track.live ? (
                    <EyeGlyph aria-hidden />
                  ) : (
                    <ArrowGlyph aria-hidden className="-rotate-90" />
                  )}
                  {track.live ? "View" : "Choose"}
                </Button>
              ) : null}
            </TakeWave>
          ),
        )}
    </VStack>
  );
}

/** The parts of a take a draft changes, or null where it is written anew. */
const changesOf = (from: Take | undefined) => (from?.changes?.length ? from.changes : null);

const isSung = (score: Score) => score.sections.some((s) => s.words.length);

/** What is new in the parts a draft changes, its lyrics, its music and its lengths told apart. */
function newIn(from: Take, changed: readonly number[]): string {
  const lyrics = from.reworded.filter((i) => !from.asWritten.includes(i)).length;
  const [music, length] = [from.redirected.length, from.retimed.length];
  if (!lyrics && !music && !length)
    return from.asWritten.length === changed.length ? ", as written" : "";
  if (changed.length === 1)
    return `, with ${namesOf(
      [lyrics && "new lyrics", music && "new music", length && "a new length"].filter(
        (what) => what !== 0,
      ),
    )}`;
  const counted = (n: number, what: string) =>
    n ? [`${n} ${what} change${n === 1 ? "" : "s"}`] : [];
  return `, with ${namesOf([
    ...counted(lyrics, "lyric"),
    ...counted(music, "music"),
    ...counted(length, "length"),
  ])}`;
}

/**
 * What a draft is, or what recording it comes to, in a line. A few parts are named, and
 * lyrics and music told apart: counted by part alone, a second change to one looked as if it was lost.
 */
function draftSaid(score: Score, from: Take | undefined): string {
  const all = score.sections.length;
  const changed = changesOf(from);
  const changes = changed?.length;
  if (!from || !changed || !changes) {
    const by = isSung(score) ? sungBy(score.voice) : "instrumental";
    return [
      `${by[0]?.toUpperCase()}${by.slice(1)}`,
      clock(score.sections.reduce((sum, s) => sum + s.seconds, 0)),
      score.key,
      `${score.tempo} BPM`,
    ].join(", ");
  }
  const now =
    score.voice && from?.voice && score.voice !== from.voice
      ? `Now with ${sungBy(score.voice)}. `
      : "";
  const what = newIn(from, changed);
  // Few parts changed read as a small recording, and ElevenLabs charges for the whole one.
  const length = clock(score.sections.reduce((sum, s) => sum + s.seconds, 0));
  const spends = `Recording uses credits for all ${length}.`;
  if (changes === all) return `${now}Every part is recorded again${what}. ${spends}`;
  const names = changed.map((i) => score.sections[i]?.name ?? "");
  const which =
    changes <= 3 && new Set(names).size === changes ? namesOf(names) : `${changes} of ${all} parts`;
  return `${now}${which} ${changes === 1 ? "is" : "are"} recorded again${what}. The rest stays as you heard it. ${spends}`;
}

type View = "lyrics" | "music";
const VIEWS = [
  { value: "lyrics", label: "Lyrics" },
  { value: "music", label: "Music" },
] as const;

/**
 * What is written and not yet recorded, read in a sheet over the track: its lyrics as a song is read,
 * and, a press away, what the music does in each part. Of a take changed in some parts, each shows
 * only those that differ. All of it is changed where it stands, or by saying so at the foot, which
 * writes the draft again while the sheet stays open to show it. Nothing is recorded until a person
 * says so here.
 */
function DraftSheet({
  open,
  onClose,
  track,
  score,
  from,
  writing,
  failed,
}: {
  open: boolean;
  onClose: () => void;
  track: TrackRecord;
  score: Score;
  /** The take it changes, where it changes one. */
  from: Take | undefined;
  /** What it is being written again for, or null while it stands. */
  writing: string | null;
  /** What was last asked of it and could not be written, to be asked again as it was, and why. */
  failed: { note: string; why: string | null } | null;
}) {
  const { editable, run } = useFlow();
  // The page's own toast is beneath the sheet, so what is refused here is said here.
  const { toast, show } = useToast({ inline: true });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [picked, setPicked] = useState<View | null>(null);
  const why = failed?.why ?? null;
  useEffect(() => {
    if (open && why) show(why, "danger");
  }, [open, why, show]);
  // Written again and no different, the draft stands as it was, which would look like nothing happened.
  const same = unchangedOf(track.jobs);
  const revising = useRef(false);
  useEffect(() => {
    if (open && revising.current && writing === null && same?.detail) show(same.detail);
    revising.current = writing !== null;
  }, [open, writing, same, show]);

  const changes = changesOf(from);
  const every = score.sections.map((_, i) => i);
  const sings = isSung(score);
  const reworded = changes ? (from?.reworded ?? []) : [];
  const replayed = changes ? (from?.replayed ?? []) : every;
  // Another voice over the same words and music leaves neither changed, so the song is read whole.
  const whole = !changes || (!reworded.length && !replayed.length);
  const views = VIEWS.filter((v) =>
    v.value === "lyrics" ? sings && (whole || reworded.length) : replayed.length,
  );
  const view = views.find((v) => v.value === picked)?.value ?? views[0]?.value;
  const changeable = editable && writing === null;

  const act = async (save: Promise<string | null>, said?: string) => {
    setBusy(true);
    const refused = await tried(save);
    setBusy(false);
    if (refused) return show(refused, "danger");
    onClose();
    if (said) void run(Promise.resolve(null), said);
  };
  const revise = async () => {
    setBusy(true);
    const refused = await tried(
      request(track.id, { kind: "score", note: note.trim() || (failed?.note ?? "") }),
    );
    setBusy(false);
    if (refused) return show(refused, "danger");
    setNote("");
  };
  // Another voice sings its parts by their directions, so those of the voice before do not come back.
  const sameVoice = !from || !isOtherVoice(from, score);
  const keepable = (field: "words" | "sound") =>
    changeable && changes && from && (field === "words" || sameVoice) ? from.id : null;
  /** Puts back a part, or every part's music; with nothing left to record, the sheet closes. */
  const keep = async (take: string, field: "words" | "sound", at: number | null) => {
    // A part only asked for again is put back whole by either.
    const whole = (i: number) => from?.asWritten.includes(i) && (at === null || i === at);
    const others = (field === "words" ? replayed : reworded).filter((i) => !whole(i));
    const own = field === "words" ? reworded : replayed;
    if (!others.length && sameVoice && (at === null || own.every((i) => i === at)))
      return act(keepRecorded(track.id, take, field, at), "Nothing is left to record");
    setBusy(true);
    const refused = await tried(keepRecorded(track.id, take, field, at));
    setBusy(false);
    if (refused) show(refused, "danger");
  };
  const saves = (save: (typed: string) => Promise<string | null>) =>
    changeable
      ? async (typed: string) => {
          const refused = await tried(save(typed));
          if (refused) show(refused, "danger");
          return refused;
        }
      : undefined;
  const parts = (at: readonly number[], field: "words" | "sound") =>
    at.map((i) => {
      const part = score.sections[i];
      const take = keepable(field);
      const lines = part?.[field] ?? [];
      const undo = async (change: LineChange) => {
        setBusy(true);
        const back = lineBack(lines, change).join("\n");
        const refused = await tried(setPart(track.id, i, field, back));
        setBusy(false);
        if (refused) show(refused, "danger");
      };
      return part ? (
        <DraftPart
          key={`${field}${i}`}
          part={part}
          field={field}
          save={saves((typed) =>
            // Its music taken out is its change taken back; its lyrics may be meant to go.
            !typed && field === "sound" && take
              ? keepRecorded(track.id, take, field, i)
              : setPart(track.id, i, field, typed),
          )}
          length={
            <PartLength
              part={part}
              was={from?.parts[i]}
              short
              busy={busy}
              onSave={saves((typed) => setPart(track.id, i, "seconds", typed))}
            />
          }
          kept={
            changes && from ? (
              <>
                <KeptStart part={part} take={from} at={i} />
                <Follows part={part} take={from} at={i} />
              </>
            ) : null
          }
          play={changes && from ? <PlayPart take={from} at={i} /> : null}
          onKeep={take ? () => void keep(take, field, i) : undefined}
          changes={take ? linesChanged(from?.parts[i]?.[field] ?? [], lines) : []}
          onUndo={(change) => void undo(change)}
          busy={busy}
        />
      ) : null;
    });

  const keepsAll = view === "music" && replayed.length > 1 ? keepable("sound") : null;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Draft"
      note={draftSaid(score, from)}
      view={view}
      bar={
        views.length > 1 || keepsAll ? (
          <HStack spacing="sm" wrap>
            {views.length > 1 ? (
              <Segmented aria-label="Draft">
                {views.map((v) => (
                  <SegmentedItem
                    key={v.value}
                    as="button"
                    selected={v.value === view}
                    onClick={() => setPicked(v.value)}
                  >
                    {v.label}
                  </SegmentedItem>
                ))}
              </Segmented>
            ) : null}
            {keepsAll ? (
              <Button
                className="ms-auto"
                disabled={busy}
                onClick={() => void keep(keepsAll, "sound", null)}
              >
                Keep all original
              </Button>
            ) : null}
          </HStack>
        ) : null
      }
      footer={
        !editable ? undefined : writing !== null ? (
          <HStack spacing="md" className="w-full">
            <ThinkingStar size="large" announce={false} />
            <VStack className="min-w-0 flex-1">
              <Text font="heading" role="status">
                Revising the draft
              </Text>
              {writing ? (
                <Text font="subhead" color="tertiary" className="truncate">
                  {writing}
                </Text>
              ) : null}
            </VStack>
          </HStack>
        ) : (
          <>
            <Line
              placement="sheet"
              label="What to change in the draft"
              placeholder="Say what to change"
              value={note}
              onChange={setNote}
              whenEmpty={failed ? "Try again" : undefined}
              onSend={() => void revise()}
              busy={busy}
            />
            {track.piece?.takes.length ? (
              <Button
                destructive
                disabled={busy}
                onClick={() => void act(dropDraft(track.id), "Draft let go")}
              >
                Let go
              </Button>
            ) : null}
            <Button
              variant="primary"
              // What is typed and not sent would be left out of the recording.
              disabled={busy || note.trim() !== ""}
              onClick={() =>
                void act(request(track.id, { kind: "take", from: changes ? from?.id : undefined }))
              }
            >
              {changes ? "Record changes" : "Record it"}
            </Button>
          </>
        )
      }
    >
      <VStack spacing="lg">
        {view === "lyrics" ? (
          whole ? (
            <InPlaceText
              label="Lyrics"
              font="body"
              multiline
              among
              value={wordsOf(score)}
              onSave={saves((typed) => setDraftWords(track.id, typed))}
            />
          ) : (
            parts(reworded, "words")
          )
        ) : null}
        {view === "music" ? (
          <>
            {/* A take changed is a piece already heard: only what becomes of it is news. */}
            {changes || !score.idea ? null : <Text>{score.idea}</Text>}
            {parts(replayed, "sound")}
          </>
        ) : null}
      </VStack>
      {toast}
    </Sheet>
  );
}

/** One part of a draft, its name and length over its lyrics or over what is heard in it. */
function DraftPart({
  part,
  field,
  save,
  length,
  kept,
  play,
  onKeep,
  changes,
  onUndo,
  busy,
}: {
  part: Score["sections"][number];
  field: "words" | "sound";
  save: ((typed: string) => Promise<string | null>) | undefined;
  /** How long it runs, changed where it stands. */
  length: ReactNode;
  /** Where it is recorded again from, where its start stays. */
  kept: ReactNode;
  /** Hears the part as it was recorded, where it changes a take. */
  play: ReactNode;
  /** Leaves this part's lyrics or music as they were recorded, where it changes a take. */
  onKeep: (() => void) | undefined;
  /** What differs in it line by line, where each may be taken back and the rest kept. */
  changes: LineChange[];
  onUndo: (change: LineChange) => void;
  busy: boolean;
}) {
  const words = field === "words";
  return (
    <VStack as="section" aria-label={part.name} spacing="sm">
      <HStack spacing="sm">
        {play}
        <Text as="h3" font="label-sm" className="min-w-0 flex-1">
          {part.name}
        </Text>
        {length}
        {onKeep ? (
          <Button
            size="small"
            disabled={busy}
            aria-label={`Keep the original ${words ? "lyrics" : "music"} of ${part.name}`}
            onClick={onKeep}
          >
            Keep original
          </Button>
        ) : null}
      </HStack>
      {kept}
      <InPlaceText
        label={words ? `Lyrics of ${part.name}` : `What is heard in ${part.name}`}
        font={words ? "body" : "subhead"}
        color={words ? "primary" : "secondary"}
        multiline
        among
        value={words ? part.words.join("\n") : directionOf(part.sound)}
        placeholder={words ? "Add lyrics" : "Say what is heard"}
        onSave={save}
      />
      {changes.map((c) => (
        <HStack key={`${c.at} ${c.was.join()}`} spacing="sm">
          <Text as="span" font="subhead" color="tertiary" className="min-w-0 flex-1">
            {lineSaid(c)}
          </Text>
          <Button
            size="small"
            disabled={busy}
            aria-label={`Undo in ${part.name}: ${lineSaid(c)}`}
            onClick={() => onUndo(c)}
          >
            Undo
          </Button>
        </HStack>
      ))}
    </VStack>
  );
}

/** A recording kept to this device, under its track's name. */
function SaveRecording({ src, title }: { src: string | null; title: string }) {
  return src ? (
    <ButtonLink as="a" href={saveHref(src, title)} download>
      <DownloadGlyph aria-hidden />
      Download
    </ButtonLink>
  ) : null;
}

/** The way to the track as listeners have it, on the recording they hear. */
function OpenTrack({ track }: { track: TrackRecord }) {
  return <PublicPage href={trackHref(track.slug)} label="Open in music" size="large" />;
}

/** The recording someone brought, heard as listeners do, and the way to replace it. */
function OwnRecording({ track }: { track: TrackRecord }) {
  const { editable, run, say } = useFlow();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const peaks = usePeaks(track.src);
  const bring = async (recording: File) => {
    const why = refusal(recording, RECORDINGS);
    if (why) return say(why, "danger");
    setBusy(true);
    await run(
      (async () => {
        const seconds = await recordingLength(recording).catch(() => null);
        if (!seconds) return "This recording could not be read.";
        const sent = await sendFile(`tracks/${track.id}`, recording, RECORDINGS);
        return "error" in sent ? sent.error : setTrackFile(track.id, sent.path, seconds);
      })(),
      "The recording is changed",
    );
    setBusy(false);
  };
  const replace = editable ? (
    <>
      <Button disabled={busy} onClick={() => file.current?.click()}>
        {track.src ? <RefreshGlyph aria-hidden /> : <PlusGlyph aria-hidden />}
        {track.src ? "Replace recording" : "Add recording"}
      </Button>
      <input
        ref={file}
        type="file"
        hidden
        accept={accepting(RECORDINGS)}
        onChange={(e) => {
          const recording = e.target.files?.[0];
          e.target.value = "";
          if (recording) void bring(recording);
        }}
      />
    </>
  ) : null;
  return (
    <section aria-label="Recording">
      <Card>
        {track.src ? (
          <TakeWave
            large
            title={track.title}
            take={{
              // The address changes with the file, so a new recording is not played from the old.
              id: track.src,
              src: track.src,
              seconds: track.duration ?? 0,
              peaks,
              parts: [],
            }}
          >
            {replace}
            <SaveRecording src={track.src} title={track.title} />
          </TakeWave>
        ) : (
          replace
        )}
      </Card>
    </section>
  );
}

/** How loud a recording is from start to end, read from the file once the page is up. */
function usePeaks(src: string | null) {
  const [peaks, setPeaks] = useState<number[]>([]);
  useEffect(() => {
    setPeaks([]);
    // Only an mp3 says how loud it is without being decoded.
    if (!src?.endsWith(".mp3")) return;
    const gone = new AbortController();
    void tried(
      fetch(src, { signal: gone.signal })
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((file) => {
          if (!gone.signal.aborted) setPeaks(loudnessOf(new Uint8Array(file)));
        }),
    );
    return () => gone.abort();
  }, [src]);
  return peaks;
}

/** Whether the lyrics were changed since the take was sung, so that it sings others. */
const isResung = (track: TrackRecord, chosen: Take | undefined) =>
  (track.piece?.sung === true || !!track.piece?.given) &&
  chosen !== undefined &&
  !sungAlike(lyricsOf(track, chosen), chosen.words);

/** Another take of a track, singing the lyrics as they stand now. */
const resing = (track: TrackRecord, piece: Piece, take: Take) =>
  remake(track.id, take.id, {
    ...settingsOf(track, piece, take),
    sung: true,
    sound: piece.sound?.id ?? null,
    verses: "",
    note: "",
  });

/**
 * A track's lyrics, read beside the take that sings them and changed where they stand. Once they
 * part from what the take sings, the way to have them sung stands over them.
 */
function Lyrics({
  track,
  chosen,
  editing,
}: {
  track: TrackRecord;
  chosen: Take | undefined;
  /** A take is open to be changed, which is where its lyrics are then settled. */
  editing: boolean;
}) {
  const { editable, run } = useFlow();
  const [busy, setBusy] = useState(false);
  const { piece } = track;
  const lyrics = lyricsOf(track, chosen);
  // An instrumental has none to write; a recording someone brought may.
  if (piece && !lyrics) return null;
  const making = track.jobs.some((j) => isLive(j) && j.kind !== "cover");
  const parted = isResung(track, chosen) && !making && !editing;
  return (
    <FlowText
      key={track.id}
      title="Lyrics"
      font="reading"
      value={lyrics}
      save={(v) => setTrackWords(track.id, v)}
      placeholder="Write the lyrics here"
      still={making}
      action={
        parted && editable && piece && chosen ? (
          <HStack spacing="sm" wrap className="enter">
            <Text color="secondary">
              {chosen.words
                ? "This take sings the earlier lyrics."
                : "This take does not sing these."}
            </Text>
            <Button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await run(resing(track, piece, chosen));
                setBusy(false);
              }}
            >
              <ComposeGlyph aria-hidden />
              Draft new take
            </Button>
          </HStack>
        ) : null
      }
    />
  );
}
