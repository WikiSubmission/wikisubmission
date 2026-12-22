"use client";

import {
  Artwork,
  Avatar,
  Button,
  Card,
  ChipLink,
  cn,
  GlyphButton,
  HStack,
  Line,
  MediaTile,
  PickAdd,
  Pill,
  Shelf,
  Text,
  TrashGlyph,
  Unfold,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { tried } from "../../../../lib/dashboard/refusals";
import {
  Flow,
  FlowBody,
  FlowPart,
  type FlowWord,
  FlowWords,
  Making,
  useFlow,
} from "../../_frame/flow";
import { RemoveDialog } from "../../_frame/remove-record";
import {
  addNamed,
  addSound,
  addTrack,
  removeTrack,
  setLimit,
  setTrackFile,
  startTracks,
} from "./actions";
import { artistPage, genrePage, soundPage, trackPage } from "./links";
import { FRESH, heardAs, type Month, type Settings, saidIn } from "./music";
import type { ArtistLine, GenreLine, SoundLine, TrackLine } from "./reads";
import { TrackRows } from "./rows";
import { MakeSettings, SoundPicks } from "./settings";
import { accepting, RECORDINGS, recordingLength, refusal, sendFile } from "./upload";

interface HomeProps {
  tracks: TrackLine[];
  sounds: SoundLine[];
  artists: ArtistLine[];
  genres: GenreLine[];
  month: Month;
  /** Whether the viewer sets the month's limit on writing. */
  sets: boolean;
  /** The sound chosen as the page opens, from a sound's own page. */
  sound: string | null;
}

/**
 * Music: add a recording, or say what a track should be and see it made; beneath, what is not
 * live yet and everything that is. What is typed also finds a live track, so there is no search
 * beside the Line.
 */
export function MusicHome(props: HomeProps) {
  return (
    <Flow live={props.tracks.some((t) => t.drawn) || props.sounds.some((s) => s.drafting)}>
      <Home {...props} />
    </Flow>
  );
}

function Home({ tracks, sounds, artists, genres, month, sets, sound }: HomeProps) {
  const { editable, say } = useFlow();
  const router = useRouter();
  const [draft, setDraft] = useState("");
  // The track whose removal is asked about; its name stays in the question as it closes.
  const [going, setGoing] = useState<TrackLine | null>(null);
  const [asked, setAsked] = useState(false);
  // Only a line that is still one thing finds: a second line is a second track.
  const query = useDeferredValue(draft).trim().toLowerCase();
  const live = tracks.filter((t) => t.live);
  const found = query
    ? live.filter((t) => [t.title, ...t.by, t.under].join(" ").toLowerCase().includes(query))
    : live;
  const open = tracks.filter((t) => !t.live).sort((a, b) => b.created.localeCompare(a.created));

  const goes = (to: (id: string) => string) => async (id: string) => {
    router.push(to(id));
    return null;
  };
  const adds = (kind: "artist" | "genre", to: (id: string) => string) => async (name: string) => {
    const made = await addNamed(kind, name);
    if ("error" in made) return made.error;
    router.push(to(made.id));
    return null;
  };
  const browse: FlowWord[] = [
    {
      key: "genres",
      leads: true,
      text: `${genres.length} ${genres.length === 1 ? "genre" : "genres"}`,
      choices: genres.map((g) => ({ value: g.id, label: g.name })),
      ...(editable
        ? { ask: { prompt: "What should the new genre be called?", more: "Add genre" } }
        : {}),
      save: (v, said) => (said ? adds("genre", genrePage) : goes(genrePage))(v),
    },
    {
      key: "artists",
      leads: true,
      text: `${artists.length} ${artists.length === 1 ? "artist" : "artists"}`,
      choices: artists.map((a) => ({
        value: a.id,
        label: a.name,
        picture: <Avatar name={a.name} src={a.picture} size="fill" />,
      })),
      ...(editable
        ? { ask: { prompt: "What is the new artist's name?", more: "Add artist" } }
        : {}),
      save: (v, said) => (said ? adds("artist", artistPage) : goes(artistPage))(v),
    },
  ];
  const made = Math.round(month.used.seconds / 60);
  const { covers } = month.used;
  return (
    <FlowBody>
      <FlowWords
        parts={[
          `${made} ${made === 1 ? "minute" : "minutes"} of music and ${covers} ${covers === 1 ? "cover" : "covers"} made this month, with $${month.used.dollars.toFixed(2)} of `,
          sets
            ? {
                key: "dollars",
                text: `$${month.dollars}`,
                ask: {
                  prompt: "How many dollars of writing a month, at most?",
                  value: String(month.dollars),
                },
                save: setLimit,
              }
            : `$${month.dollars}`,
          " spent on writing. Listeners browse ",
          browse[0] as FlowWord,
          " and ",
          browse[1] as FlowWord,
          ".",
        ]}
      />
      {editable ? (
        <VStack spacing="md">
          <AddRecording />
          <MakeLine draft={draft} setDraft={setDraft} sounds={sounds} first={sound} />
        </VStack>
      ) : null}
      {open.length ? (
        <FlowPart title="In the making">
          <Shelf label="In the making" size="large">
            {open.map((t) => (
              <MediaTile
                action={
                  editable ? (
                    <GlyphButton
                      variant="glass"
                      aria-label={`Remove ${t.title}`}
                      title="Remove"
                      onClick={() => {
                        setGoing(t);
                        setAsked(true);
                      }}
                    >
                      <TrashGlyph />
                    </GlyphButton>
                  ) : null
                }
                key={t.id}
                href={trackPage(t.id)}
                artwork={
                  <Making on={t.making}>
                    <Artwork
                      src={t.artwork}
                      seed={t.id}
                      size="fill"
                      drawing={t.drawing}
                      glyph={!t.making}
                    />
                  </Making>
                }
                title={t.title}
                subtitle={t.standing}
              />
            ))}
          </Shelf>
        </FlowPart>
      ) : null}
      {going ? (
        <RemoveDialog
          open={asked}
          onClose={() => setAsked(false)}
          title="Remove track"
          note={`${going.title} and its takes are removed. This cannot be undone.`}
          remove={() => removeTrack(going.id)}
          onRemoved={() => {
            setAsked(false);
            say(`${going.title} is removed`);
          }}
        />
      ) : null}
      {/* A line that is not a track's name leaves the list as it was, since it is being written. */}
      <TrackRows title="Live" tracks={found.length ? found : live} />
    </FlowBody>
  );
}

/**
 * The way most tracks begin: a finished recording, chosen or dropped here, which becomes a track
 * and opens on its page.
 */
function AddRecording() {
  const { run, say } = useFlow();
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);

  /** A recording brought: its track is made, the file sent to its folder, then its page opened. */
  const bring = async (brought: File) => {
    const why = refusal(brought, RECORDINGS);
    if (why) return say(why, "danger");
    setBusy(true);
    const kept = await run(
      (async () => {
        const seconds = await recordingLength(brought).catch(() => null);
        if (!seconds) return "This recording could not be read.";
        const track = await addTrack(brought.name.replace(/\.[^.]+$/u, "").replace(/_+/gu, " "));
        if ("error" in track) return track.error;
        const sent = await sendFile(`tracks/${track.id}`, brought, RECORDINGS);
        const failed =
          "error" in sent ? sent.error : await setTrackFile(track.id, sent.path, seconds);
        if (failed) {
          // A track with nothing to hear would stand in the shelf for no reason.
          await removeTrack(track.id);
          return failed;
        }
        router.push(trackPage(track.id));
        return null;
      })(),
    );
    if (!kept) setBusy(false);
  };

  return (
    <Card
      className={cn("rounded-sheet p-sheet-margin", over && "outline-2 outline-accent")}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const brought = e.dataTransfer.files[0];
        if (brought && !busy) void bring(brought);
      }}
    >
      <HStack spacing="md" wrap>
        <VStack className="min-w-0 flex-1">
          <Text as="h2" font="heading">
            New track
          </Text>
          <Text font="subhead" color="tertiary">
            MP3, M4A or AAC, at most 50 MB. Choose one or drop it here.
          </Text>
        </VStack>
        <Button
          size="large"
          variant="primary"
          disabled={busy}
          onClick={() => file.current?.click()}
        >
          {busy ? "Adding" : "Add recording"}
        </Button>
      </HStack>
      <input
        ref={file}
        type="file"
        hidden
        accept={accepting(RECORDINGS)}
        onChange={(e) => {
          const brought = e.target.files?.[0];
          e.target.value = "";
          if (brought) void bring(brought);
        }}
      />
    </Card>
  );
}

/** The Line that has the AI make a track, a line each, in a sound chosen by its drawing. */
function MakeLine({
  draft,
  setDraft,
  sounds,
  first,
}: {
  draft: string;
  setDraft: (draft: string) => void;
  sounds: SoundLine[];
  first: string | null;
}) {
  const { run, say } = useFlow();
  const router = useRouter();
  // None is Freestyle: the line alone.
  const [sound, setSound] = useState(first);
  const [setting, setSetting] = useState(first !== null);
  const [adding, setAdding] = useState(false);
  const [settings, setSettings] = useState<Partial<Settings>>({});
  const { lines: said } = saidIn(draft);
  // What the line plainly says stands until it is set: verses alone are never sung.
  const set: Settings = {
    ...FRESH,
    sung: said[0]?.sung ?? !said[0]?.passage,
    ...settings,
  };
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  // Sent here from a sound's page to say what the track should be.
  useEffect(() => {
    if (first) field.current?.focus();
  }, [first]);

  const send = async () => {
    if (!draft.trim() && !set.words.trim()) return say("Say what it should be.");
    setBusy(true);
    if (adding) {
      const made = await tried(addSound(draft));
      setBusy(false);
      if (typeof made === "string" || "error" in made)
        return say(typeof made === "string" ? made : made.error, "danger");
      setDraft("");
      // It is trained on its own page, where its samples arrive.
      return router.push(soundPage(made.id));
    }
    const started = await tried(startTracks(draft, sound, set));
    setBusy(false);
    if (typeof started === "string" || "error" in started)
      return say(typeof started === "string" ? started : started.error, "danger");
    setDraft("");
    setSetting(false);
    setSound(null);
    setSettings({});
    const [one, ...more] = started.made;
    void run(
      Promise.resolve(null),
      more.length ? `${started.made.length} tracks are added` : `${one?.title} is added`,
      async () => {
        const gone = await Promise.all(started.made.map((t) => removeTrack(t.id)));
        return gone.find(Boolean) ?? null;
      },
    );
  };

  const chosen = sounds.find((s) => s.id === sound);
  const heard = draft.trim() ? heardAs(draft) : "";
  return (
    <Line
      label={adding ? "What the new sound should remind you of" : "What the track should be"}
      name={
        <>
          {adding ? "New sound" : "Prompt"}
          <Pill size="small">Experimental</Pill>
        </>
      }
      leads={false}
      placeholder={
        adding
          ? "What should the new sound remind you of?"
          : sound
            ? "What is it about? A verse, a moment, a feeling"
            : "What is it about, and how should it sound?"
      }
      value={draft}
      onChange={setDraft}
      onSend={() => void send()}
      action={adding ? "Draft it" : "Make it"}
      finds
      busy={busy}
      fieldRef={field}
      onEscape={() => {
        setAdding(false);
        setSetting(false);
        setSound(null);
      }}
      whenEmpty={!adding && set.words.trim() ? "Make it" : undefined}
      note={
        !adding && (heard || chosen) ? (
          <HStack spacing="sm" wrap className="enter">
            {heard}
            {chosen ? <ChipLink href={soundPage(chosen.id)}>Train sound</ChipLink> : null}
          </HStack>
        ) : null
      }
    >
      <SoundPicks
        sounds={sounds}
        value={adding ? undefined : sound}
        onChange={(id) => {
          // Pressed again, the one that stands folds its settings away.
          setSetting(adding || id !== sound || !setting);
          setAdding(false);
          setSound(id);
          // The voices and samples are the sound's own.
          if (id !== sound) setSettings((s) => ({ ...s, voice: "", sample: null }));
        }}
      >
        <PickAdd
          label="Add sound"
          selected={adding}
          onSelect={() => {
            setSound(null);
            setAdding(!adding);
            field.current?.focus();
          }}
        />
      </SoundPicks>
      <Unfold spacing="md" open={!adding && (setting || draft.trim() !== "")}>
        <MakeSettings
          sound={chosen}
          value={set}
          onChange={(change) => setSettings((s) => ({ ...s, ...change }))}
          many={said.length > 1}
        />
      </Unfold>
    </Line>
  );
}
