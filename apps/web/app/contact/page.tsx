import { site, socials } from "@ws/site";
import {
  ArrowOutGlyph,
  BrandGlyph,
  Fact,
  Facts,
  HStack,
  MailGlyph,
  Page,
  PageHeader,
  Text,
  VStack,
} from "@ws/ui";
import { CopyText } from "../../components/copy-text";
import { legalTrail } from "../../lib/legal";
import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";

const meta: PageMeta = {
  kind: "page",
  title: "Contact",
  shareTitle: "Contact WikiSubmission",
  description: `Write to the ${site.name} nonprofit by email at ${site.contact} or on Discord, and follow its work on GitHub, YouTube, and X.`,
  path: site.contactPage,
  image: { kind: "page", p: "contact" },
  breadcrumbs: legalTrail("Contact", site.contactPage),
};
export const metadata = pageMeta(meta);

/** The up-right arrow at a linked row's trailing edge: the row leads to another site. */
// In a box as wide as the copy button's target, so every trailing glyph stands in one column.
const arrow = (
  <span className="inline-flex size-hit-xs shrink-0 items-center justify-center">
    <ArrowOutGlyph color="tertiary" aria-hidden />
  </span>
);

/** A place's address as a person would type it: `github.com/WikiSubmission`, `status.wikisubmission.org`. */
const where = (href: string) => {
  const url = new URL(href);
  return url.host.replace(/^www\./, "") + url.pathname.replace(/\/$/, "");
};

/** Discord is informal, so it follows the email as the second way to reach us; the rest are where we publish. */
const informal = socials.filter((s) => s.id === "discord");
const published = socials.filter((s) => s.id !== "discord");

/** A social place as a row that opens it in a new tab, ending on its mark and the arrow. */
function SocialFact({ place }: { place: (typeof socials)[number] }) {
  return (
    <Fact
      name={place.label}
      href={place.href}
      target="_blank"
      rel="noreferrer"
      accessory={
        <HStack spacing="sm" className="ms-auto shrink-0 ps-sm">
          <BrandGlyph brand={place.id} size="sm" />
          {arrow}
        </HStack>
      }
    >
      {where(place.href)}
    </Fact>
  );
}

/**
 * Every way to reach us, in the reading column as Donate sets its rows: the email, which copies
 * from its row, and Discord after it as the informal way; then, under Follow us, where we publish,
 * from the site map's socials; then, under Status, whether the services are up. Each row ends on its mark and the arrow or the copy button, a step clear of an address long
 * enough to wrap.
 */
export default function Contact() {
  return (
    <Page header={<PageHeader title="Contact" lede="Write to us by email." />} backdrop="meridians">
      <JsonLd page={meta} />
      <VStack spacing="xl" width="reading">
        <Facts label="Contact">
          <Fact
            name="Email"
            href={`mailto:${site.contact}`}
            accessory={
              <HStack spacing="sm" className="ms-auto shrink-0 ps-sm">
                <MailGlyph className="size-icon-sm" aria-hidden />
                <CopyText text={site.contact} label="Copy the email address" />
              </HStack>
            }
          >
            {site.contact}
          </Fact>
          {informal.map((place) => (
            <SocialFact key={place.id} place={place} />
          ))}
        </Facts>
        <VStack as="section" spacing="md" aria-labelledby="follow">
          <Text as="h2" id="follow" font="heading">
            Follow us
          </Text>
          <Facts label="Follow us">
            {published.map((place) => (
              <SocialFact key={place.id} place={place} />
            ))}
          </Facts>
        </VStack>
        {/* Whether the site, the app and SubmissionAI are up: not a way to reach us, so a group of its own. */}
        <VStack as="section" spacing="md" aria-labelledby="status">
          <Text as="h2" id="status" font="heading">
            Status
          </Text>
          <Facts label="Status">
            <Fact
              name="Services"
              href={site.status}
              target="_blank"
              rel="noreferrer"
              accessory={<span className="ms-auto shrink-0 ps-sm">{arrow}</span>}
            >
              {where(site.status)}
            </Fact>
          </Facts>
        </VStack>
      </VStack>
    </Page>
  );
}
