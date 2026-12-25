import { Page, PageHeader } from "@ws/ui";
import { GroupDirectory } from "../../components/group-directory";
import { LEGAL_INDEX, LEGAL_LABEL, legalGroup } from "../../lib/legal";
import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";

const meta: PageMeta = {
  kind: "page",
  title: LEGAL_LABEL,
  shareTitle: "The WikiSubmission nonprofit",
  description:
    "WikiSubmission's transparency records, bylaws, privacy policy, and terms of service, with the organization's registration and contact.",
  path: LEGAL_INDEX,
  image: { kind: "page", p: "nonprofit" },
  breadcrumbs: [[LEGAL_LABEL, LEGAL_INDEX]],
};
export const metadata = pageMeta(meta);

/** The header's lede: who we are, what it costs a reader, and who answers for the work. */
const WHO_WE_ARE =
  "We make the message of God freely accessible and examinable through open-source apps, tools, and creative works. We present it with its sources, and you verify for yourself. No one owns the organization. A board directs it, and its records are public.";

/**
 * Nonprofit's own page: who the organization is as the header's lede, then each document as a
 * compact card. The particulars (status, EIN) are on Transparency and Donate. It was the index at
 * `/legal`, which redirects here.
 */
export default function Nonprofit() {
  return (
    <Page header={<PageHeader title={LEGAL_LABEL} lede={WHO_WE_ARE} />} backdrop="meridians">
      <JsonLd page={meta} />
      <GroupDirectory group={legalGroup} compact lg={4} />
    </Page>
  );
}
