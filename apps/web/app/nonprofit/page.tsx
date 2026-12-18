import { Page, PageHeader } from "@ws/ui";
import { GroupDirectory } from "../../components/group-directory";
import { LEGAL_INDEX, LEGAL_LABEL, legalGroup } from "../../lib/legal";
import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";

const meta: PageMeta = {
  kind: "page",
  title: LEGAL_LABEL,
  description:
    "WikiSubmission's transparency records, bylaws, privacy policy, and terms of service, with the organization's registration and contact.",
  path: LEGAL_INDEX,
  image: { kind: "page", p: "nonprofit" },
  breadcrumbs: [[LEGAL_LABEL, LEGAL_INDEX]],
};
export const metadata = pageMeta(meta);

/**
 * The header's lede, who the organization is, in two paragraphs set alike: the mission, ending at
 * what we make rather than on the clause `site.mission` carries for llms.txt, then who answers for
 * the work. The lede is one block of text, so each paragraph is a block inside it.
 */
const WHO_WE_ARE = [
  "A nonprofit that keeps the message of God open to everyone through open-source apps, tools, and creative works.",
  "Everything we make is free to use. No one owns the organization. A board directs it, and its records are public.",
] as const;

/**
 * Nonprofit's own page: who the organization is as the header's lede, then each document as a
 * compact card. The particulars (status, EIN) are on Transparency and Donate. It was the index at
 * `/legal`, which redirects here.
 */
export default function Nonprofit() {
  return (
    <Page
      header={
        <PageHeader
          title={LEGAL_LABEL}
          lede={WHO_WE_ARE.map((line, i) => (
            <span key={line} className={i ? "block pt-sm" : "block"}>
              {line}
            </span>
          ))}
        />
      }
      backdrop="meridians"
    >
      <JsonLd page={meta} />
      <GroupDirectory group={legalGroup} compact lg={4} />
    </Page>
  );
}
