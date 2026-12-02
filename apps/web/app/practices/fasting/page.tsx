import { site } from "@ws/site";
import { Page } from "@ws/ui";
import { getViewer } from "../../../lib/auth/server";
import { JsonLd } from "../../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../../lib/meta/page-meta";
import { accountCity } from "../../../lib/practices/city";
import { Practices } from "../frame";
import { PRACTICES_HEADER } from "../header";

const PATH = `${site.practices}/fasting`;
const meta: PageMeta = {
  kind: "page",
  title: "Fasting",
  path: PATH,
  image: { kind: "page", p: "fasting" },
  description:
    "The month of fasting for your city, day by day from dawn to sunset, with its first and last fasts and the Night of Destiny.",
  breadcrumbs: [
    ["Practices", site.practices],
    ["Fasting", PATH],
  ],
};
export const metadata = pageMeta(meta);

/** The month of fasting, the second of the practices, for the city the reader keeps. */
export default async function FastingPage() {
  const viewer = await getViewer();
  return (
    <Page header={PRACTICES_HEADER} backdrop="dawn">
      <JsonLd page={meta} />
      <Practices
        path={PATH}
        initial={viewer ? await accountCity(viewer) : null}
        signedIn={!!viewer}
      />
    </Page>
  );
}
