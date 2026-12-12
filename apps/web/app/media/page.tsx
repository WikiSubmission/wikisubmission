import { site } from "@ws/site";
import { Page, PageHeader, VStack } from "@ws/ui";
import { RECENTLY_ADDED } from "../../content/shelves";
import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";
import { TRACKS_HREF } from "../../lib/music";
import { artistsIn, tracks } from "../../lib/music/catalog";
import { homedGroup } from "../../lib/site-groups";
import { ArtistShelf } from "../music/artist-shelf";
import { FeaturedCard } from "../music/featured-cards";
import { MusicSection } from "../music/music-sections";
import { TrackShelf } from "../music/track-shelf";

const group = homedGroup("media");

const meta: PageMeta = {
  kind: "page",
  title: group.label,
  description:
    "What WikiSubmission shares to hear and watch, starting with music from the Submission community, free and without ads.",
  path: group.home,
  image: { kind: "page", p: "media" },
  breadcrumbs: [[group.label, group.home]],
};
export const metadata = pageMeta(meta);

export const dynamic = "force-dynamic";
export default async function Media() {
  const [list, added] = await Promise.all([tracks(), tracks({ recentlyAdded: 13 })]);
  const latest = list[0];
  const recent = added.filter((t) => t.id !== latest?.id).slice(0, 12);
  const artists = await artistsIn(list);
  return (
    <Page header={<PageHeader title={group.label} />} backdrop="echo">
      <JsonLd page={meta} />
      <VStack spacing="xl">
        <MusicSection id="media-music" title="Music" href={site.music}>
          {latest ? <FeaturedCard latest track={latest} list={list.slice(0, 13)} /> : null}
        </MusicSection>
        {recent.length ? (
          <MusicSection id="media-recent" title={RECENTLY_ADDED} href={TRACKS_HREF}>
            <TrackShelf label={RECENTLY_ADDED} tracks={recent} />
          </MusicSection>
        ) : null}
        {artists.length ? (
          <MusicSection id="media-artists" title="Artists">
            <ArtistShelf artists={artists} />
          </MusicSection>
        ) : null}
      </VStack>
    </Page>
  );
}
