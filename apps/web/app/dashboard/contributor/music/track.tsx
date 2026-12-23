"use client";

import { loudnessOf } from "@ws/db/contract";
import {
  Artwork,
  Avatar,
  Button,
  Card,
  ChevronGlyph,
  Chip,
  clock,
  cn,
  focusRing,
  GlyphButton,
  Grid,
  HStack,
  InPlaceText,
  PickAdd,
  PickTile,
  PickTiles,
  StarGlyph,
  Text,
  Unfold,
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
  stagesOf,
  sungAlike,
} from "./music";
import type { ArtistLine, GenreLine, Piece, SoundLine, Take, TrackRecord } from "./reads";
import { EditTake, lyricsOf, settingsOf } from "./settings";
import { accepting, PICTURES, RECORDINGS, recordingLength, refusal, sendFile } from "./upload";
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
      send: (note) => request(track.id, { kind: "cover", note }),
    };
  // While a take is open to be changed, that is where what to change is said.
  else if (piece && !editing)
    line = {
      label: part === null ? "What to change in the track" : "What to change in this part",
      placeholder:
        part !== null
          ? "What should change here?"
          : piece.draft
            ? "Say what to change in the draft"
            : "Say what to change",
      ...(part !== null && chosen
        ? {
            about: {
              label: chosen.parts[part]?.name ?? "",
              onClear: () => setPointed(null),
            },
          }
        : { whenEmpty: takes.length && !piece.draft ? "Another take" : undefined }),
      send: async (said) => {
        const name = renamedIn(said);
        if (name) return setTrack(track.id, "title", name);
        if (said) {
          // Names repeat among the parts, so the one meant is numbered too.
          const only = part === null ? "" : `Only part ${part + 1}, ${chosen?.parts[part]?.name}: `;
          const why = await request(track.id, {
            kind: "score",
            note: `${only}${said}`,
            from: piece.draft ? undefined : chosen?.id,
          });
          if (!why) setPointed(null);
          return why;
        }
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
        {piece?.draft ? null : <Lyrics track={track} chosen={chosen} editing={editing} />}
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
          !editable ? null : track.live ? (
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
          ) : (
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
  onPart,
  onChoose,
}: TrackProps & {
  chosen: Take | undefined;
  part: number | null;
  editing: boolean;
  onEdit: (on: boolean) => void;
  onPart: (part: number | null) => void;
  onChoose: (take: string | null) => void;
}) {
  const { editable, run } = useFlow();
  const { piece } = track;
  if (!piece) return null;
  const making = makingOf(track.jobs, month);
  const failed = making ? null : failedOf(track.jobs);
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
              <Chip onClick={() => void run(stopMaking(track.id), "What was waiting is stopped")}>
                Stop
              </Chip>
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
        <Draft track={track} piece={piece} score={piece.draft} from={chosen} />
      ) : null}
      {failed && !(piece.draft && failed.kind === "score") ? <Failed track={track} /> : null}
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
              standing={heard ? "Listeners hear this take" : undefined}
            >
              {heard ? <OpenTrack track={track} /> : null}
              {/* Listeners hear a live track's own take until another is used in its place. */}
              {editable && track.live && !heard ? (
                <Button
                  variant="primary"
                  onClick={() =>
                    void run(makeLive(track.id, t.id), "Listeners now hear this take", () =>
                      makeLive(track.id, piece.take),
                    )
                  }
                >
                  Use this take
                </Button>
              ) : null}
              {editable && !making && !editing ? (
                <Chip onClick={() => onEdit(true)}>Edit take</Chip>
              ) : null}
              {editable && piece.takes.length > 1 && !heard ? (
                <Chip
                  onClick={() => {
                    onChoose(null);
                    void run(letGo(t.id, true), "Take let go", () => letGo(t.id, false));
                  }}
                >
                  Let go
                </Chip>
              ) : null}
            </TakeWave>
          </Card>
        ) : (
          <TakeWave key={t.id} take={t} title={track.title}>
            {editable ? (
              <Chip
                onClick={() => {
                  onChoose(t.id);
                  // A track not yet live goes by the take chosen, and by the next one made; a live
                  // one keeps what is heard.
                  if (!track.live) void run(chooseTake(track.id, t.id)).then(() => onChoose(null));
                }}
              >
                Choose
              </Chip>
            ) : null}
          </TakeWave>
        ),
      )}
    </VStack>
  );
}

/**
 * What is written and not yet recorded: its idea, then each part with its lyrics and its direction,
 * all changed where they stand or in the Line. Where it is a take changed in some parts, the rest is
 * said to be as recorded, and kept. Nothing is recorded until a person says so, and that stands over
 * the parts, however many there are.
 */
function Draft({
  track,
  piece,
  score,
  from,
}: {
  track: TrackRecord;
  piece: Piece;
  score: Score;
  /** The take it changes, where it changes one. */
  from: Take | undefined;
}) {
  const { editable, run, say } = useFlow();
  const changes = from?.changes?.length ? from.changes : null;
  const head = useRef<HTMLDivElement>(null);
  // It comes of lyrics changed further down the page, and stands above the takes.
  useEffect(() => {
    head.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const [busy, setBusy] = useState(false);
  const sung = score.sections.some((s) => s.words.length);
  const act = async (save: Promise<string | null>, said?: string) => {
    setBusy(true);
    await run(save, said);
    setBusy(false);
  };
  const set = (at: number, field: "words" | "sound") =>
    editable
      ? async (typed: string) => {
          const why = await tried(setPart(track.id, at, field, typed));
          if (why) say(why, "danger");
          return why;
        }
      : undefined;
  return (
    <VStack as="section" aria-label="Draft" spacing="lg" className="enter">
      <VStack ref={head} spacing="md" className="scroll-mt-bars">
        <VStack spacing="xs">
          <Text as="h2" font="heading">
            Draft
          </Text>
          {/* A take changed is a piece already heard: only what becomes of it is news. */}
          {changes ? (
            <Text font="subhead" color="secondary">
              {changes.length === score.sections.length
                ? "Every part is recorded again, close to how it was played."
                : `${changes.length} of ${score.sections.length} parts ${changes.length === 1 ? "is" : "are"} recorded again. The rest stays as you heard it.`}
            </Text>
          ) : (
            <>
              <Text font="subhead" color="secondary">
                {score.idea}
              </Text>
              <Text font="subhead" color="tertiary">
                {[
                  score.key,
                  `${score.tempo} beats a minute`,
                  clock(score.sections.reduce((all, s) => all + s.seconds, 0)),
                ].join(", ")}
              </Text>
            </>
          )}
        </VStack>
        {editable ? (
          <HStack spacing="sm" wrap>
            <Button
              variant="primary"
              disabled={busy}
              onClick={() =>
                void act(request(track.id, { kind: "take", from: changes ? from?.id : undefined }))
              }
            >
              {changes ? "Record changes" : "Record it"}
            </Button>
            {piece.takes.length ? (
              <Chip disabled={busy} onClick={() => void act(dropDraft(track.id), "Draft let go")}>
                Let go
              </Chip>
            ) : null}
          </HStack>
        ) : null}
      </VStack>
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
  );
}

/**
 * One part of a draft, skimmed: its lyrics, and in a line what the music does where that is new. Its
 * name opens the whole direction, and lyrics to be written where it has none.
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
  return (
    <Grid
      as="section"
      aria-label={part.name}
      cols={4}
      spacing="xs"
      alignment="baseline"
      className="gap-x-lg"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Direction of ${part.name}`}
        onClick={() => setOpen(!open)}
        className={cn("hover-wash -mx-xs rounded-control px-xs text-start", focusRing)}
      >
        <HStack as="span" spacing="xs">
          <Text
            as="span"
            font="label-sm"
            color={stands === "kept" ? "tertiary" : "secondary"}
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
      <VStack className="min-w-0 @wide:col-span-3">
        {part.words.length ? words : null}
        <Unfold open={!open && stands !== "music"}>
          <Text font="subhead" color="tertiary" className="truncate">
            {stands ? "As recorded" : direction}
          </Text>
        </Unfold>
        <Unfold open={open}>
          <VStack spacing="xs" alignment="leading">
            {sung && !part.words.length ? words : null}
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
    </Grid>
  );
}

/** Why nothing came of the last thing asked, and the way to ask it again. */
function Failed({ track }: { track: TrackRecord }) {
  const { editable, run } = useFlow();
  const job = failedOf(track.jobs) as TrackRecord["jobs"][number] | null;
  if (!job) return null;
  return (
    <HStack spacing="sm" wrap className="min-h-hit">
      <Text color="danger" className="min-w-0 flex-1">
        {job.detail || "It was not made."}
      </Text>
      {editable ? (
        <Chip
          onClick={() =>
            void run(
              request(
                track.id,
                job.kind === "take"
                  ? { kind: "take", from: job.take_id ?? undefined }
                  : { kind: "score", note: job.note },
              ),
            )
          }
        >
          Try again
        </Chip>
      ) : null}
    </HStack>
  );
}

/** The way to the track as listeners have it, on the recording they hear. */
function OpenTrack({ track }: { track: TrackRecord }) {
  return <PublicPage href={trackHref(track.slug)} label="Open in music" />;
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
      <Chip disabled={busy} onClick={() => file.current?.click()}>
        {track.src ? "Replace recording" : "Add recording"}
      </Chip>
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
              note: "",
            }}
          >
            {track.live ? <OpenTrack track={track} /> : null}
            {replace}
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
            <Chip
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await run(resing(track, piece, chosen));
                setBusy(false);
              }}
            >
              Draft new take
            </Chip>
          </HStack>
        ) : null
      }
    />
  );
}
