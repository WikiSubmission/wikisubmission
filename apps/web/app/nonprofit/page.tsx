import { site } from "@ws/site";
import { Fact, Facts, Page, PageHeader, Text, VStack } from "@ws/ui";
import { GroupDirectory } from "../../components/group-directory";
import { BYLAWS } from "../../content/bylaws";
import { LISTINGS, PRIVACY, TERMS } from "../../content/legal";
import { TRANSPARENCY } from "../../content/transparency";
import { longDay } from "../../lib/format";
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

/**
 * Nonprofit's own page: each document as a large card, with when it last changed, then the
 * organization's particulars. It was the index at `/legal`, which redirects here.
 */
export default function Nonprofit() {
  return (
    <Page
      header={<PageHeader title={LEGAL_LABEL} lede={legalGroup.description} />}
      backdrop="meridians"
    >
      <JsonLd page={meta} />
      <VStack spacing="xl">
        <GroupDirectory
          group={legalGroup}
          foot={(link) => {
            const updated = UPDATED[link.href];
            return updated ? `Updated ${longDay(updated)}` : null;
          }}
        />
        <VStack width="reading">
          <Text as="h2" font="title">
            The organization
          </Text>
          <Facts label="The organization">
            <Fact name="Name">{site.name}</Fact>
            <Fact name="Status">{site.legal.status}</Fact>
            <Fact name="EIN">{site.legal.ein}</Fact>
            <Fact name="Contact" href={`mailto:${site.contact}`}>
              {site.contact}
            </Fact>
          </Facts>
        </VStack>
      </VStack>
    </Page>
  );
}
