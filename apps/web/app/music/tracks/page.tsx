import { EmptyState, Page, PageHeader, VStack } from "@ws/ui";
import { NOTHING_PUBLISHED } from "../../../content/errors";
import { JsonLd } from "../../../lib/meta/json-ld";
import { pageMeta } from "../../../lib/meta/page-meta";
import { TRACKS_HREF } from "../../../lib/music";
import { tracks } from "../../../lib/music/catalog";
import { PlayActions } from "../play-actions";
import { TrackList } from "../track-list";

export const dynamic = "force-dynamic";

const META = {
  kind: "page" as const,
  title: "All tracks",
  shareTitle: "Every track on WikiSubmission",
  description: "Every track shared by the Submission community, the newest first, free to hear.",
};

export const metadata = pageMeta({
  ...META,
  path: TRACKS_HREF,
  image: { kind: "page", p: "music" },
});

/**
 * Every track, the newest first, as a list with Play and Shuffle: the tracks alone, from Music's bar,
 * as the app's Tracks page (`TracksView`).
 */
export default async function TracksPage() {
  const list = await tracks();
  return (
    <Page header={<PageHeader title="Tracks" />} backdrop="echo">
      <JsonLd page={{ ...META, path: TRACKS_HREF }} />
      {list.length ? (
        <VStack spacing="md">
          <PlayActions tracks={list} />
          <TrackList tracks={list} label="Tracks" />
        </VStack>
      ) : (
        <EmptyState>{NOTHING_PUBLISHED}</EmptyState>
      )}
    </Page>
  );
}
