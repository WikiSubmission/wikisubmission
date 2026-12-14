import { isUuid } from "@ws/db";
import { PageSheetFooter } from "@ws/reader";
import { site } from "@ws/site";
import { ArrowOutGlyph, ButtonLink, clock, Fact, Facts, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { CopyAddress } from "../../../../../components/copy-address";
import { Failure } from "../../../../../components/failure";
import { supabaseEnv } from "../../../../../lib/auth/env";
import { toolById } from "../../../../../lib/dashboard/tools";
import { longDay } from "../../../../../lib/format";
import { pageMeta } from "../../../../../lib/meta/page-meta";
import {
  creditLine,
  musicUrl,
  needsNote,
  RIGHTS,
  rightsOf,
  trackHref,
} from "../../../../../lib/music";
import { requireTool } from "../../../_frame/access";
import { DataText } from "../../../_frame/data-text";
import { EditableFact } from "../../../_frame/editable-fact";
import { LiveSwitch } from "../../../_frame/live-switch";
import { RemoveRecord } from "../../../_frame/remove-record";
import { SheetTitle } from "../../../_frame/sheet-frame";
import { Group } from "../../../_frame/tab-page";
import { removeTrack, setTrack, setTrackFeatured, setTrackPublished } from "../actions";
import { TrackCover, TrackFile } from "../files";
import { MISSED, type Missed, trackSheet } from "../links";
import { artistLines, genreLines, trackRecord } from "../reads";
import { TrackArtists } from "../track-artists";

type Params = { params: Promise<{ id: string }> };
type Search = { searchParams: Promise<{ missed?: string | string[] }> };

export async function generateMetadata({ params }: Params) {
  return pageMeta({
    kind: "page",
    title: "Track",
    description:
      "One track: its recording, artists, cover, genre, date and lyrics, why it may be shared, and whether listeners hear it.",
    path: trackSheet((await params).id),
    index: false,
  });
}

const listed = new Intl.ListFormat("en", { style: "long", type: "conjunction" });

/**
 * One track in the sheet: its facts, whether listeners hear it (once its recording is in and why
 * it may be shared is said) and whether it is featured (once they do); its artists in order; its
 * recording and cover; its rights; its lyrics; and at the foot the way to remove it and, once
 * listeners hear it, its page on the site and its address to pass on. Arriving from the new
 * track's steps, it says what they could not finish (`missed`).
 */
export default async function TrackSheet({ params, searchParams }: Params & Search) {
  const id = (await params).id;
  const asked = (await searchParams).missed;
  const missed = (typeof asked === "string" ? asked.split(",") : [])
    .filter((m): m is Missed => Object.hasOwn(MISSED, m))
    .map((m) => MISSED[m]);
  await requireTool("music-tracks", trackSheet(id));
  if (!isUuid(id)) notFound();
  const [s, artists, genres] = await Promise.all([trackRecord(id), artistLines(), genreLines()]);
  if (!s) notFound();
  const backend = supabaseEnv().url;
  const rights = rightsOf(s.rights);
  // What it still lacks before listeners may hear it, in words, as the switch's reason.
  const lacking = [
    s.audio_path ? "" : "its recording",
    s.rights ? "" : "why it may be shared",
    s.rights && needsNote(s.rights) && !s.rights_note ? "its credit or license" : "",
  ].filter(Boolean);
  const ready = lacking.length === 0;
  const set = (key: string) => setTrack.bind(null, id, key);
  const credited = new Set(s.artists.map((a) => a.id));
  return (
    <>
      <SheetTitle title={s.title} caption={creditLine(s.artists)} />
      {missed.length ? (
        <Failure why={`The track was added, but not ${missed.join(" or ")}. Add it here.`} />
      ) : null}
      <PageSheetFooter>
        <div className="me-auto">
          <RemoveRecord
            label="Remove track"
            note={
              s.published
                ? "It comes off the site and is removed. Its recording and cover are kept."
                : "Its recording and cover are kept."
            }
            remove={removeTrack.bind(null, id)}
            back={toolById("music-tracks").href}
          />
        </div>
        {s.published ? (
          <>
            <CopyAddress address={`${site.url}${trackHref(s.slug)}`} />
            <ButtonLink href={trackHref(s.slug)} target="_blank" rel="noreferrer">
              <ArrowOutGlyph aria-hidden />
              Public page
            </ButtonLink>
          </>
        ) : null}
      </PageSheetFooter>
      <VStack spacing="lg">
        {/* Whether it is live leads the sheet, apart from its facts: it is the one thing about
            a track that changes what listeners get, and what the rest is in service of. */}
        <Facts label="Live">
          <Fact
            name="Live"
            detail={
              ready || s.published
                ? "Listeners hear it on the site and in the apps."
                : `Still needs ${listed.format(lacking)}.`
            }
          >
            <LiveSwitch
              label="Live"
              value={s.published}
              editable={ready || s.published}
              save={setTrackPublished.bind(null, id)}
            />
          </Fact>
          <Fact
            name="Featured"
            detail={s.published ? "Leads Music's Featured row." : "Once it is live."}
          >
            <LiveSwitch
              label="Featured"
              value={s.featured}
              editable={s.published}
              save={setTrackFeatured.bind(null, id)}
            />
          </Fact>
        </Facts>
        <Facts label="Track">
          <Fact name="Title">
            <EditableFact
              label="Title"
              value={s.title}
              editable
              field={{ kind: "text", maxLength: 200 }}
              save={set("title")}
            />
          </Fact>
          <Fact name="Released">
            <EditableFact
              label="Released"
              value={s.released ?? ""}
              shown={s.released ? longDay(s.released) : "None"}
              editable
              field={{ kind: "date" }}
              save={set("released")}
            />
          </Fact>
          <Fact name="Genre">
            <EditableFact
              label="Genre"
              value={s.genre_id ?? ""}
              shown={genres.find((g) => g.id === s.genre_id)?.name ?? "None"}
              editable
              field={{
                kind: "choice",
                options: [
                  { value: "", label: "None" },
                  ...genres.map((g) => ({ value: g.id, label: g.name })),
                ],
              }}
              save={set("genre_id")}
            />
          </Fact>
          <Fact name="Length">{s.audio_path ? clock(s.duration) : "None"}</Fact>
        </Facts>
        <Group id="artists" title="Artists">
          <TrackArtists
            track={id}
            artists={s.artists}
            choices={artists.filter((a) => !credited.has(a.id))}
          />
        </Group>
        <Group id="recording" title="Recording">
          <TrackFile
            id={id}
            src={s.audio_path ? musicUrl(backend, s.audio_path) : null}
            duration={s.duration}
          />
        </Group>
        <Group id="cover" title="Cover">
          <TrackCover id={id} src={s.cover_path ? musicUrl(backend, s.cover_path) : null} />
        </Group>
        <Group id="rights" title="Rights">
          <Facts label="Rights">
            <Fact name="Why it may be shared">
              <EditableFact
                label="Why it may be shared"
                value={s.rights ?? ""}
                shown={rights?.label ?? "None"}
                missing={!s.rights}
                editable
                field={{
                  kind: "choice",
                  options: RIGHTS.map((r) => ({ value: r.value, label: r.label })),
                }}
                save={set("rights")}
              />
            </Fact>
            <Fact
              name="Credit or license"
              detail="Shown on the track's page: who gave the permission, or which license."
            >
              <EditableFact
                label="Credit or license"
                value={s.rights_note}
                shown={s.rights_note || "None"}
                missing={needsNote(s.rights) && !s.rights_note}
                editable
                field={{
                  kind: "text",
                  maxLength: 1000,
                  placeholder: "CC BY 4.0, from the artist's site",
                }}
                save={set("rights_note")}
              />
            </Fact>
          </Facts>
        </Group>
        <Group id="lyrics" title="Lyrics">
          <Facts label="Lyrics">
            <Fact name="Words" long>
              <DataText
                label="Lyrics"
                value={s.lyrics}
                dir="auto"
                lang=""
                editable
                save={set("lyrics")}
              />
            </Fact>
          </Facts>
        </Group>
      </VStack>
    </>
  );
}
