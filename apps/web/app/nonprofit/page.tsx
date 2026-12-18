import { site } from "@ws/site";
import { Lede, Page, PageHeader, Text, VStack } from "@ws/ui";
import { GroupDirectory } from "../../components/group-directory";
import { BYLAWS } from "../../content/bylaws";
import { LISTINGS, PRIVACY, TERMS } from "../../content/legal";
import { TRANSPARENCY } from "../../content/transparency";
import { dayOf } from "../../lib/format";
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

/** When each document last changed, by its address, for the foot of its card. */
const UPDATED: Record<string, string> = {
  [site.terms]: TERMS.updated,
  [site.privacy]: PRIVACY.updated,
  [site.listings]: LISTINGS.updated,
  [site.transparency]: TRANSPARENCY.updated,
  [site.bylaws]: BYLAWS.updated,
};

/** What follows the mission: what the work costs a reader, and who answers for it. */
const STEWARDSHIP =
  "Everything we make is free to use. No one owns the organization. A board directs it, and its records are public.";

/**
 * Nonprofit's own page: who the organization is, then each document as a compact card with when
 * it last changed. The particulars (status, EIN) are on Transparency and Donate. It was the index
 * at `/legal`, which redirects here.
 */
export default function Nonprofit() {
  return (
    <Page
      header={<PageHeader title={LEGAL_LABEL} lede={legalGroup.description} />}
      backdrop="meridians"
    >
      <JsonLd page={meta} />
      <VStack spacing="xl">
        <VStack as="section" spacing="sm" width="reading" aria-labelledby="who-we-are">
          <Text as="h2" id="who-we-are" font="title">
            Who we are
          </Text>
          <Lede width="reading">{site.mission}</Lede>
          <Text color="secondary">{STEWARDSHIP}</Text>
        </VStack>
        <GroupDirectory
          group={legalGroup}
          compact
          lg={4}
          foot={(link) => {
            const updated = UPDATED[link.href];
            return updated ? `Updated ${dayOf(updated)}` : null;
          }}
        />
      </VStack>
    </Page>
  );
}
