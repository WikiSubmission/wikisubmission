import { site } from "@ws/site";
import { Page } from "@ws/ui";
import { CITY_SEARCH_FAILED } from "../../../content/practices";
import { getViewer } from "../../../lib/auth/server";
import { toolById } from "../../../lib/dashboard/tools";
import { JsonLd } from "../../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../../lib/meta/page-meta";
import { locateCity } from "../../../lib/practices/actions";
import { accountCity } from "../../../lib/practices/city";
import { yourCommunity } from "../../../lib/practices/community";
import { prayerNotify } from "../../../lib/practices/notify";
import { CommunityCard } from "../community-card";
import { Practices } from "../frame";
import { PRACTICES_HEADER } from "../header";
import { PrayerGuide } from "../prayer-guide";

const PATH = `${site.practices}/prayer-times`;
const meta: PageMeta = {
  kind: "page",
  title: "Prayer times",
  path: PATH,
  image: { kind: "page", p: "prayer-times" },
  description:
    "The five daily prayers for your city, from dawn to night, with the next one and the time left until it. No account needed.",
  breadcrumbs: [
    ["Practices", site.practices],
    ["Prayer times", PATH],
  ],
};
export const metadata = pageMeta(meta);

type Props = { searchParams: Promise<{ q?: string | string[] }> };

/**
 * The prayer times for the city the reader keeps. A place looked up by the words in the address
 * (`?q=Cairo`) opens Any place on it, so a look-up can be shared; the reader's own city is left as
 * it is unless they choose to keep that one. Signed in, the prayers' notifications and, for a
 * Submitter, their community are read with the city for their cards.
 */
export default async function PrayerTimesPage({ searchParams }: Props) {
  const raw = (await searchParams).q;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 160) ?? "";
  const [viewer, found] = await Promise.all([
    getViewer(),
    q ? locateCity(q, q).catch(() => ({ error: CITY_SEARCH_FAILED })) : null,
  ]);
  const city = viewer ? accountCity(viewer) : null;
  const [initial, notify, yours] =
    viewer && city
      ? await Promise.all([city, prayerNotify(viewer), yourCommunity(viewer, city)])
      : [null, null, null];
  return (
    <Page header={PRACTICES_HEADER} backdrop="dawn">
      <JsonLd page={meta} />
      <Practices
        path={PATH}
        initial={initial}
        signedIn={!!viewer}
        lookup={q ? { q, found } : null}
        notify={notify}
        manage={toolById("my-notifications").href}
        community={yours ? <CommunityCard yours={yours} /> : null}
        guide={<PrayerGuide />}
      />
    </Page>
  );
}
