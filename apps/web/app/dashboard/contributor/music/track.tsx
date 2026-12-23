"use client";

import { loudnessOf } from "@ws/db/contract";
import {
  ArrowGlyph,
  Artwork,
  Avatar,
  Button,
  ButtonLink,
  Card,
  CheckGlyph,
  ChevronGlyph,
  ComposeGlyph,
  clock,
  cn,
  DownloadGlyph,
  EditGlyph,
  EyeGlyph,
  focusRing,
  GlyphButton,
  HStack,
  InPlaceText,
  Line,
  MusicGlyph,
  MuteGlyph,
  PhotoGlyph,
  PickAdd,
  PickTile,
  PickTiles,
  PlusGlyph,
  RefreshGlyph,
  Sheet,
  StarGlyph,
  StopGlyph,
  Text,
  TrashGlyph,
  Unfold,
  useToast,
  VolumeGlyph,
  VStack,
  Waveform,
} from "@ws/ui";
import { useEffect, useRef, useState } from "react";
import { tried } from "../../../../lib/dashboard/refusals";
import { longDay } from "../../../../lib/format";
import { needsNote, RIGHTS, trackHref } from "../../../../lib/music";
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
import { RemoveRecord } from "../../_frame/remove-record";
import {
  chooseTake,
  dropDraft,
  letGo,
  makeLive,
  remake,
  removeTrack,
  request,
  setBy,
  setFeatured,
  setHeard,
  setPart,
  setTrack,
  setTrackCover,
  setTrackFile,
  setTrackWords,
  stopMaking,
} from "./actions";
import { musicHome } from "./links";
import {
  directionOf,
  FREESTYLE,
  failedOf,
  gapOf,
  isLive,
  isRunning,
  type Month,
  makingOf,
  passageOf,
  renamedIn,
  type Score,
  saveHref,
  stagesOf,
  sungAlike,
} from "./music";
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
  const part = pointed && pointed !== "cover" && chosen?.parts[pointed.part] ? pointed.part : null;

  // A draft that could not be written leaves nothing to press, so the Line asks for it again.
  const failed = failedOf(track.jobs);
  const unwritten =
    failed && failed.kind !== "take" ? (failed as TrackRecord["jobs"][number]) : null;

  // A draft opens to be read as it is written. One put back as it was, after a recording that failed,
  // waits to be opened, and so does one there when the page is.
  const [reading, setReading] = useState(false);
  const written = piece?.draft ? JSON.stringify(piece.draft) : null;
  const before = useRef({ written, last: written });
  useEffect(() => {
    const was = before.current;
    if (written && !was.written && written !== was.last) setReading(true);
    if (!written) setReading(false);
    before.current = { written, last: written ?? was.last };
  }, [written]);

  const edit = (on: boolean) => {
    setPointed(null);
    setEditing(on);
  };

  let line: FlowLine | undefined;
  if (pointed === "cover")
    line = {
      label: "What the cover should show",
      placeholder: "What should the picture show?",
      about: { label: "The cover", onClear: () => setPointed(null) },
      whenEmpty: track.covers.length ? "Another cover" : "Draw a cover",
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
            whenEmpty: unwritten ? "Try again" : takes.length ? "Another take" : undefined,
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
        // Another take sings the lyrics as they stand, changed or not.
        return chosen && isResung(track, chosen)
          ? resing(track, piece, chosen)
          : request(track.id, { kind: "take" });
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
        {piece?.draft ? (
          <DraftSheet
            open={reading}
            onClose={() => setReading(false)}
            track={track}
            piece={piece}
            score={piece.draft}
            from={chosen}
            again={unwritten?.note ?? null}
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
    text: track.genre?.name ?? "which genre",
    // Listeners browse by genre, but a track is heard without one.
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
    const sung = made("sung", piece.sung ? "with vocals" : "instrumental");
    return [
      "By ",
      by,
      piece.sound ? ", after " : ", in ",
      sound,
      ...(passage ? [", from ", verses] : []),
      ...(piece.sung === null ? [] : [", ", sung]),
      ".",
      " Filed under ",
      genre,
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
    ", filed under ",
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
  // Without a cover yet, it is one with the track being made.
  const drawing = track.jobs.some((j) => isLive(j) && (j.kind === "cover" || !track.artwork));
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
                    <MuteGlyph aria-hidden />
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
                <VolumeGlyph aria-hidden />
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
  const { run, say } = useFlow();
  const file = useRef<HTMLInputElement>(null);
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
        <PickAdd label="Add picture" onSelect={() => file.current?.click()} />
      </PickTiles>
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
  onPart,
  onChoose,
}: TrackProps & {
  chosen: Take | undefined;
  part: number | null;
  editing: boolean;
  onEdit: (on: boolean) => void;
  onRead: () => void;
  onPart: (part: number | null) => void;
  onChoose: (take: string | null) => void;
}) {
  const { editable, run } = useFlow();
  const { piece } = track;
  useFailure(track.jobs);
  if (!piece) return null;
  const making = makingOf(track.jobs, month);
  const waits = track.jobs.some((j) => j.status === "queued" && j.kind !== "cover");
  const stages = stagesOf(track.jobs);
  // Once it is written, what it will be is said while it is recorded.
  const recording = track.jobs.some((j) => isRunning(j) && j.kind === "take");
  const asked = track.jobs.find((j) => isLive(j) && j.kind !== "cover")?.note;
  const heard = track.live && chosen?.id === piece.take;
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
      {/* Each stays where it was made, the newest first, so choosing one moves nothing. */}
      {piece.takes.map((t) =>
        t.id === chosen?.id ? (
          <Card key={t.id}>
            <TakeWave
              take={t}
              title={track.title}
              large
              part={part}
              // A draft's parts are changed in the draft.
              onPart={editable && !making && !piece.draft ? onPart : undefined}
              mark={
                heard ? (
                  <ButtonLink href={trackHref(track.slug)} target="_blank" rel="noreferrer">
                    <CheckGlyph aria-hidden />
                    Selected version
                  </ButtonLink>
                ) : !track.live && piece.takes.length > 1 && t.id === piece.take ? (
                  <HStack spacing="xs">
                    <CheckGlyph aria-hidden />
                    <Text font="label-sm">Selected version</Text>
                  </HStack>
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
                  <VolumeGlyph aria-hidden />
                  Use this take
                </Button>
              ) : null}
              {editable && !making && !editing ? (
                <Button onClick={() => onEdit(true)}>
                  <EditGlyph aria-hidden />
                  Edit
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
          </Card>
        ) : (
          <TakeWave key={t.id} take={t} title={track.title}>
            {editable ? (
              <Button
                onClick={() => {
                  onChoose(t.id);
                  // A track not yet live goes by the take chosen, and by the next one made; a live
                  // one keeps what is heard.
                  if (!track.live) void run(chooseTake(track.id, t.id)).then(() => onChoose(null));
                }}
              >
                {/* The check is the selected take's; this one would move up to be it. */}
                <ArrowGlyph aria-hidden className="-rotate-90" />
                Choose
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

/** What recording a draft comes to, in a line. */
function draftSaid(score: Score, from: Take | undefined): string {
  const all = score.sections.length;
  const changes = changesOf(from)?.length;
  if (!changes)
    return `${all} ${all === 1 ? "part" : "parts"}, ${clock(score.sections.reduce((sum, s) => sum + s.seconds, 0))}, not recorded yet.`;
  if (changes === all) return "Every part is recorded again, close to how it was played.";
  return `${changes} of ${all} parts ${changes === 1 ? "is" : "are"} recorded again. The rest stays as you heard it.`;
}

/**
 * What is written and not yet recorded, read in a sheet over the track: each part with its lyrics and
 * its direction, changed where they stand, or the whole of it by saying so at the foot. Of a take
 * changed in some parts, those that stay as recorded are only named. Nothing is recorded until a
 * person says so here.
 */
function DraftSheet({
  open,
  onClose,
  track,
  piece,
  score,
  from,
  again,
}: {
  open: boolean;
  onClose: () => void;
  track: TrackRecord;
  piece: Piece;
  score: Score;
  /** The take it changes, where it changes one. */
  from: Take | undefined;
  /** What was last asked of it and could not be written, to be asked again as it was. */
  again: string | null;
}) {
  const { editable, run } = useFlow();
  // The page's own toast is beneath the sheet, so what is refused here is said here.
  const { toast, show } = useToast({ inline: true });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const changes = changesOf(from);
  const sung = score.sections.some((s) => s.words.length);
  const act = async (save: Promise<string | null>, said?: string) => {
    setBusy(true);
    const why = await tried(save);
    setBusy(false);
    if (why) return show(why, "danger");
    setNote("");
    onClose();
    if (said) void run(Promise.resolve(null), said);
  };
  const set = (at: number, field: "words" | "sound") =>
    editable
      ? async (typed: string) => {
          const why = await tried(setPart(track.id, at, field, typed));
          if (why) show(why, "danger");
          return why;
        }
      : undefined;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Draft"
      note={
        changes
          ? draftSaid(score, from)
          : [
              score.key,
              `${score.tempo} beats a minute`,
              clock(score.sections.reduce((all, s) => all + s.seconds, 0)),
            ].join(", ")
      }
      footer={
        editable ? (
          <>
            <Line
              placement="sheet"
              label="What to change in the draft"
              placeholder="Say what to change"
              value={note}
              onChange={setNote}
              whenEmpty={again === null ? undefined : "Try again"}
              icon={<RefreshGlyph aria-hidden />}
              onSend={() =>
                void act(request(track.id, { kind: "score", note: note.trim() || (again ?? "") }))
              }
              busy={busy}
            />
            {piece.takes.length ? (
              <Button
                destructive
                disabled={busy}
                onClick={() => void act(dropDraft(track.id), "Draft let go")}
              >
                <TrashGlyph aria-hidden />
                Let go
              </Button>
            ) : null}
            <Button
              variant="primary"
              disabled={busy}
              onClick={() =>
                void act(request(track.id, { kind: "take", from: changes ? from?.id : undefined }))
              }
            >
              <MusicGlyph aria-hidden />
              {changes ? "Record changes" : "Record it"}
            </Button>
          </>
        ) : undefined
      }
    >
      <VStack spacing="md">
        {/* A take changed is a piece already heard: only what becomes of it is news. */}
        {changes || !score.idea ? null : (
          <Text font="subhead" color="secondary">
            {score.idea}
          </Text>
        )}
        {score.sections.map((s, i) => (
          <DraftPart
            // biome-ignore lint/suspicious/noArrayIndexKey: a part is its place, and names repeat
            key={i}
            part={s}
            sung={sung}
            stands={
              !changes
                ? null
                : !changes.includes(i)
                  ? "kept"
                  : from?.replayed.includes(i)
                    ? null
                    : "music"
            }
            save={(field) => set(i, field)}
          />
        ))}
      </VStack>
      {toast}
    </Sheet>
  );
}

/**
 * One part of a draft, skimmed: its lyrics, and in a line what the music does where that is new. A part
 * that stays as recorded is its name alone. The name opens the whole of it, with lyrics to be written
 * where it has none.
 */
function DraftPart({
  part,
  sung,
  stands,
  save,
}: {
  part: Score["sections"][number];
  sung: boolean;
  /** What stays of the take it changes: all of it, its music under other words, or nothing. */
  stands: "kept" | "music" | null;
  save: (field: "words" | "sound") => ((typed: string) => Promise<string | null>) | undefined;
}) {
  const [open, setOpen] = useState(false);
  const words = (
    <InPlaceText
      label={`Lyrics of ${part.name}`}
      font="body"
      multiline
      among
      value={part.words.join("\n")}
      placeholder="Add lyrics"
      onSave={save("words")}
    />
  );
  const direction = directionOf(part.sound);
  const kept = stands === "kept";
  return (
    <VStack as="section" aria-label={part.name} spacing="xs">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`${part.name}${kept ? ", as recorded" : ""}`}
        onClick={() => setOpen(!open)}
        className={cn("hover-wash -mx-xs rounded-control px-xs text-start", focusRing)}
      >
        <HStack as="span" spacing="xs">
          <Text
            as="span"
            font="label-sm"
            color={kept ? "tertiary" : "secondary"}
            className="min-w-0 flex-1"
          >
            {part.name}
          </Text>
          <Text as="span" font="subhead" color="tertiary" className="tabular-nums">
            {clock(part.seconds)}
          </Text>
          <ChevronGlyph direction={open ? "down" : "right"} color="tertiary" aria-hidden />
        </HStack>
      </button>
      {part.words.length && !kept ? words : null}
      {stands ? null : (
        <Unfold open={!open}>
          <Text font="subhead" color="tertiary" className="truncate">
            {direction}
          </Text>
        </Unfold>
      )}
      <Unfold open={open}>
        <VStack spacing="xs" alignment="leading">
          {kept || (sung && !part.words.length) ? words : null}
          <InPlaceText
            label={`What is heard in ${part.name}`}
            font="subhead"
            color="secondary"
            multiline
            among
            value={direction}
            onSave={save("sound")}
          />
        </VStack>
      </Unfold>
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
