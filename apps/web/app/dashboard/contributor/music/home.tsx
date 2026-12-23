"use client";

import {
  Artwork,
  Avatar,
  Button,
  ButtonLink,
  Card,
  ComposeGlyph,
  cn,
  GlyphButton,
  HStack,
  Line,
  MediaTile,
  PickAdd,
  Pill,
  PlusGlyph,
  Segmented,
  SegmentedItem,
  SetupText,
  Shelf,
  SlidersGlyph,
  Text,
  TrashGlyph,
  Unfold,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { tried } from "../../../../lib/dashboard/refusals";
import { Flow, FlowBody, FlowPart, type FlowWord, FlowWords, useFlow } from "../../_frame/flow";
import { RemoveDialog } from "../../_frame/remove-record";
import {
  addNamed,
  addSound,
  addTrack,
  removeTrack,
  setLimit,
  setTrackFile,
  startTrack,
} from "./actions";
import { artistPage, genrePage, soundPage, trackPage } from "./links";
import { FRESH, followsIn, heardAs, lyricsIn, type Month, type Settings, saidIn } from "./music";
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
  // Lyrics given for the next track; null while the prompt is to inspire them.
  const [lyrics, setLyrics] = useState<string | null>(null);
  // The track whose removal is asked about; its name stays in the question as it closes.
  const [going, setGoing] = useState<TrackLine | null>(null);
  const [asked, setAsked] = useState(false);
  // With lyrics given, the draft is how they should sound, and names nothing on the page.
  const query = useDeferredValue(lyrics === null ? draft : "")
    .trim()
    .toLowerCase();
  const live = tracks.filter((t) => t.live);
  const found = query
    ? live.filter((t) =>
        [t.title, ...t.artists.map((a) => a.name), t.under].join(" ").toLowerCase().includes(query),
      )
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
          <MakeLine
            draft={draft}
            setDraft={setDraft}
            lyrics={lyrics}
            setLyrics={setLyrics}
            sounds={sounds}
            first={sound}
          />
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
                  <Artwork
                    src={t.artwork}
                    seed={t.id}
                    size="fill"
                    drawing={t.drawing}
                    making={t.drawn && !t.artwork}
                  />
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
          <PlusGlyph aria-hidden />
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

const WAYS = [
  { value: "inspire", label: "Inspire" },
  { value: "lyrics", label: "Provide lyrics" },
] as const;

/**
 * The Line that has the AI make a track, after an artist or as the prompt alone says. It is filled one
 * of two ways: Inspire says what the track is about and leaves the rest open, and Provide lyrics
 * takes the words to sing, with how they should sound beneath.
 */
function MakeLine({
  draft,
  setDraft,
  lyrics,
  setLyrics,
  sounds,
  first,
}: {
  draft: string;
  setDraft: (draft: string) => void;
  /** Null while it is to be inspired. */
  lyrics: string | null;
  setLyrics: (lyrics: string | null) => void;
  sounds: SoundLine[];
  first: string | null;
}) {
  const { say } = useFlow();
  const router = useRouter();
  // None is Freestyle: the prompt alone.
  const [sound, setSound] = useState(first);
  const [setting, setSetting] = useState(first !== null);
  // Whose music a new preset follows; null while none is being added.
  const [adding, setAdding] = useState<string | null>(null);
  const [settings, setSettings] = useState<Partial<Settings>>({});
  const said = saidIn(draft);
  // What the prompt plainly says stands until it is set.
  const set: Settings = { ...FRESH, sung: "sung" in said && said.sung === true, ...settings };
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  // Lyrics put away for the other way, and what was pasted before it was parted.
  const away = useRef("");
  const whole = useRef<{ text: string; about: string; lyrics: string } | null>(null);
  // Sent here from a sound's page to say what the track should be.
  useEffect(() => {
    if (first) field.current?.focus();
  }, [first]);

  const part = (text: string, found: { about: string; lyrics: string }) => {
    whole.current = { text, ...found };
    setDraft(found.about);
    setLyrics(found.lyrics);
  };
  const type = (text: string) => {
    if (adding !== null) return setAdding(text);
    if (lyrics !== null) return setLyrics(text);
    // Lyrics pasted in go where lyrics go. Typed a letter at a time, nothing moves by itself.
    const found = text.length - draft.length > 20 ? lyricsIn(text) : null;
    if (found) part(text, found);
    else setDraft(text);
  };
  const way = (to: (typeof WAYS)[number]["value"]) => {
    if (to === "lyrics") {
      const found = lyricsIn(draft);
      if (found) part(draft, found);
      else setLyrics(away.current);
    } else {
      const was = whole.current;
      // Parted and not touched since, it goes back as it was pasted.
      if (was && was.about === draft && was.lyrics === lyrics) {
        setDraft(was.text);
        away.current = "";
      } else away.current = lyrics ?? "";
      setLyrics(null);
    }
    field.current?.focus();
  };

  const send = async () => {
    if (adding !== null) {
      if (!adding.trim()) return say("Say whose music it should follow.");
      setBusy(true);
      const made = await tried(addSound(followsIn(adding)));
      setBusy(false);
      if (typeof made === "string" || "error" in made)
        return say(typeof made === "string" ? made : made.error, "danger");
      setAdding(null);
      // It is trained on its own page, where its samples arrive.
      return router.push(soundPage(made.id));
    }
    if (lyrics !== null && !lyrics.trim()) return say("Add the lyrics first.");
    if (lyrics === null && !draft.trim()) return say("Say what it should be.");
    setBusy(true);
    const started = await tried(
      startTrack(draft, sound, {
        ...set,
        ...(lyrics === null ? { words: "" } : { sung: true, words: lyrics }),
      }),
    );
    if (typeof started === "string" || "error" in started) {
      setBusy(false);
      return say(typeof started === "string" ? started : started.error, "danger");
    }
    // Its draft is written, read and recorded on its own page.
    router.push(trackPage(started.id));
  };

  const chosen = sounds.find((s) => s.id === sound);
  const heard = heardAs(draft);
  const gives = lyrics !== null;
  return (
    <Line
      label={
        adding !== null
          ? "Whose music the new preset follows"
          : gives
            ? "The lyrics to sing"
            : "What the track should be"
      }
      name={
        <>
          {adding !== null ? "New preset" : "Prompt"}
          <Pill size="small">Experimental</Pill>
        </>
      }
      modes={
        adding === null ? (
          <Segmented aria-label="How to prompt">
            {WAYS.map((w) => (
              <SegmentedItem
                key={w.value}
                as="button"
                selected={gives === (w.value === "lyrics")}
                onClick={() => way(w.value)}
              >
                {w.label}
              </SegmentedItem>
            ))}
          </Segmented>
        ) : null
      }
      lines={adding === null && gives}
      leads={false}
      placeholder={
        adding !== null
          ? "Whose music? For one film or album, add it after a colon"
          : gives
            ? "Paste or write the lyrics, with a blank line between verses"
            : sound
              ? "What is it about? A verse, a moment, a feeling"
              : "What is it about, and how should it sound?"
      }
      value={adding ?? lyrics ?? draft}
      onChange={type}
      onSend={() => void send()}
      action="Draft it"
      icon={<ComposeGlyph aria-hidden />}
      finds
      busy={busy}
      fieldRef={field}
      onEscape={() => {
        setAdding(null);
        setSetting(false);
        setSound(null);
      }}
      note={
        adding === null && (heard || chosen) ? (
          <HStack spacing="sm" wrap className="enter">
            {heard}
            {chosen ? (
              <ButtonLink href={soundPage(chosen.id)}>
                <SlidersGlyph aria-hidden />
                Manage preset
              </ButtonLink>
            ) : null}
          </HStack>
        ) : null
      }
    >
      <SoundPicks
        sounds={sounds}
        value={adding !== null ? undefined : sound}
        onChange={(id) => {
          // Pressed again, the one that stands folds its settings away.
          setSetting(adding !== null || id !== sound || !setting);
          setAdding(null);
          setSound(id);
        }}
      >
        <PickAdd
          label="Add preset"
          selected={adding !== null}
          onSelect={() => {
            setSound(null);
            setAdding(adding === null ? "" : null);
            field.current?.focus();
          }}
        />
      </SoundPicks>
      <Unfold spacing="md" open={adding === null && (setting || gives || draft.trim() !== "")}>
        <MakeSettings
          sound={chosen}
          sounds={sounds}
          onSound={setSound}
          value={set}
          onChange={(change) => setSettings((s) => ({ ...s, ...change }))}
          from={gives ? "lyrics" : "prompt"}
        >
          <Unfold open={gives}>
            <SetupText
              label="Direction"
              settled
              value={draft}
              onChange={setDraft}
              placeholder="Read from the lyrics"
            />
          </Unfold>
        </MakeSettings>
      </Unfold>
    </Line>
  );
}
