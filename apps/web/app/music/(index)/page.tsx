import { site } from "@ws/site";
import { JsonLd } from "../../../lib/meta/json-ld";
import { pageMeta } from "../../../lib/meta/page-meta";
import { tracks } from "../../../lib/music/catalog";
import { MusicHome } from "../music-home";

export const dynamic = "force-dynamic";
const meta = {
  kind: "page",
  title: "Music",
  shareTitle: "Music from the Submission community",
  description:
    "Music from the Submission community, free to hear and without ads, with every track on WikiSubmission listed by artist and by genre.",
  path: site.music,
  image: { kind: "page", p: "music" },
} as const;
export const metadata = pageMeta(meta);

/** All the music: the featured tracks, the artists, then every track, the newest first. */
export default async function MusicPage() {
  return (
    <MusicHome list={await tracks()}>
      <JsonLd page={meta} />
    </MusicHome>
  );
}
