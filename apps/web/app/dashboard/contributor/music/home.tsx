"use client";

import { Artwork, GlyphButton, MediaTile, Shelf, TrashGlyph } from "@ws/ui";
import { useRouter } from "next/navigation";
import { type Ref, useRef, useState } from "react";
import { justMade } from "../../../../lib/dashboard/coded";
import { Flow, FlowBody, FlowPart, useFlow } from "../../_frame/flow";
import { UploadCard, type UploadHandle } from "../../_frame/flow/upload-card";
import { RemoveDialog } from "../../_frame/remove-record";
import { SectionAdd } from "../../_frame/section-add";
import { addTrack, removeTrack, setTrackFile } from "./actions";
import { trackPage } from "./links";
import type { TrackLine } from "./reads";
import { TrackRows } from "./rows";
import { accepting, RECORDINGS, recordingLength, refusal, sendFile } from "./upload";

/** Music: add a recording; beneath, what is not live yet and everything that is. */
export function MusicHome({ tracks }: { tracks: TrackLine[] }) {
  return (
    <Flow live={tracks.some((t) => t.drawn)}>
      <Home tracks={tracks} />
    </Flow>
  );
}

function Home({ tracks }: { tracks: TrackLine[] }) {
  const { editable, say } = useFlow();
  const recording = useRef<UploadHandle>(null);
  // The track whose removal is asked about; its name stays in the question as it closes.
  const [going, setGoing] = useState<TrackLine | null>(null);
  const [asked, setAsked] = useState(false);
  const live = tracks.filter((t) => t.live);
  const open = tracks.filter((t) => !t.live).sort((a, b) => b.created.localeCompare(a.created));

  return (
    <FlowBody>
      {editable ? <AddRecording ref={recording} /> : null}
      {open.length ? (
        <FlowPart
          title="In the making"
          add={
            editable ? (
              <SectionAdd label="Add recording" onClick={() => recording.current?.choose()} />
            ) : null
          }
        >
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
                href={trackPage(t)}
                artwork={
                  <Artwork src={t.artwork} seed={t.id} size="fill" making={t.drawn && !t.artwork} />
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
          note={`${going.title} is removed. This cannot be undone.`}
          remove={() => removeTrack(going.id)}
          onRemoved={() => {
            setAsked(false);
            say(`${going.title} is removed`);
          }}
        />
      ) : null}
      <TrackRows title="Live" tracks={live} />
    </FlowBody>
  );
}

/**
 * How a track begins: a finished recording, chosen or dropped here, which becomes a track
 * and opens on its page.
 */
function AddRecording({ ref }: { ref: Ref<UploadHandle> }) {
  const { run, say } = useFlow();
  const router = useRouter();

  const [busy, setBusy] = useState(false);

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
        router.push(trackPage(justMade(track.id)));
        return null;
      })(),
    );
    if (!kept) setBusy(false);
  };

  return (
    <UploadCard
      ref={ref}
      title="New track"
      note="MP3, M4A or AAC, at most 50 MB."
      action="Add recording"
      busy={busy}
      accept={accepting(RECORDINGS)}
      bring={([first]) => {
        if (first) void bring(first);
      }}
    />
  );
}
