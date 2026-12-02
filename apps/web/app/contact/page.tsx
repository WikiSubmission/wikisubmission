import { site, socials } from "@ws/site";
import { ArrowOutGlyph, BrandGlyph, Fact, Facts, HStack, Page, PageHeader, VStack } from "@ws/ui";
import { legalTrail } from "../../lib/legal";
import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";

const meta: PageMeta = {
  kind: "page",
  title: "Contact",
  description: `Reach the ${site.name} nonprofit by email at ${site.contact}, on our Discord server, or on GitHub, YouTube, and X.`,
  path: site.contactPage,
  image: { kind: "page", p: "contact" },
  breadcrumbs: legalTrail("Contact", site.contactPage),
};
export const metadata = pageMeta(meta);

/** The up-right arrow at a linked row's trailing edge: the row leads to another site. */
const arrow = <ArrowOutGlyph color="tertiary" aria-hidden />;

/** A place's address as a person would type it: `github.com/WikiSubmission`, `status.wikisubmission.org`. */
const where = (href: string) => {
  const url = new URL(href);
  return url.host.replace(/^www\./, "") + url.pathname.replace(/\/$/, "");
};

/**
 * Every way to reach us, as one list in the reading column: the address for anything private,
 * whether the site is up, then the places from the site map's socials, each row ending on its
 * mark and the arrow, a step clear of an address long enough to wrap.
 */
export default function Contact() {
  return (
    <Page
      header={
        <PageHeader title="Contact" lede="Email us for anything private, or find us on Discord." />
      }
      backdrop="meridians"
    >
      <JsonLd page={meta} />
      <VStack width="reading">
        <Facts label="Contact">
          <Fact name="Email" href={`mailto:${site.contact}`}>
            {site.contact}
          </Fact>
          <Fact
            name="Status"
            href={site.status}
            target="_blank"
            rel="noreferrer"
            accessory={<span className="ms-auto shrink-0 ps-sm">{arrow}</span>}
          >
            {where(site.status)}
          </Fact>
          {socials.map((s) => (
            <Fact
              key={s.id}
              name={s.label}
              href={s.href}
              target="_blank"
              rel="noreferrer"
              accessory={
                <HStack spacing="sm" className="ms-auto shrink-0 ps-sm">
                  <BrandGlyph brand={s.id} size="sm" />
                  {arrow}
                </HStack>
              }
            >
              {where(s.href)}
            </Fact>
          ))}
        </Facts>
      </VStack>
    </Page>
  );
}
