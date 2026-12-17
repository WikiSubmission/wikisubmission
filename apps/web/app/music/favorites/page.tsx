import { Page, PageHeader } from "@ws/ui";
import { authClient, getViewer } from "../../../lib/auth/server";
import { pageMeta } from "../../../lib/meta/page-meta";
import { FAVORITES_HREF } from "../../../lib/music";
import { favoriteTracks } from "../../../lib/music/catalog";
import { AccountFavorites, GuestFavorites } from "./guest-favorites";

export const dynamic = "force-dynamic";

export const metadata = pageMeta({
  kind: "page",
  title: "Favorite tracks",
  description:
    "The tracks you keep as favorites on WikiSubmission, the latest kept first, to play or shuffle.",
  path: FAVORITES_HREF,
  index: false,
});

/**
 * The listener's favorite tracks, the latest kept first, with Play and Shuffle: the account's, or
 * a guest's kept in this browser until they sign in.
 */
export default async function FavoritesPage() {
  const viewer = await getViewer();
  const list = viewer ? await favoriteTracks(await authClient()) : [];
  return (
    <Page
      header={<PageHeader title="Favorites" lede="The tracks you keep, the latest first." />}
      backdrop="echo"
    >
      {viewer ? <AccountFavorites tracks={list} /> : <GuestFavorites />}
    </Page>
  );
}
