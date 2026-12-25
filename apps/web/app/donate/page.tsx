import { site } from "@ws/site";
import {
  ArrowOutGlyph,
  BrandGlyph,
  ButtonLink,
  Fact,
  Facts,
  HStack,
  Page,
  PageHeader,
  Text,
  TextLink,
  VStack,
} from "@ws/ui";
import { CopyText } from "../../components/copy-text";
import { GroupDirectory } from "../../components/group-directory";
import { legalGroup, legalTrail } from "../../lib/legal";
import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";

const meta: PageMeta = {
  kind: "page",
  title: "Donate",
  shareTitle: "Donate to WikiSubmission",
  description:
    "Contribute to WikiSubmission, a 501(c)(3) nonprofit, once or monthly through Stripe, or by PayPal, GoFundMe or Zelle, to keep its work free and open.",
  path: site.donate,
  image: { kind: "page", p: "donate" },
  breadcrumbs: legalTrail("Donate", site.donate),
};
export const metadata = pageMeta(meta);

/** Stripe's own donation pages: each takes the amount, the card, Apple Pay or Google Pay. */
const STRIPE = {
  once: "https://donate.stripe.com/dRmeV6bVIeic9Xt9KfeAg00",
  monthly: "https://donate.stripe.com/4gMeV69NAde86Lhe0veAg03",
} as const;

/** The other ways to contribute, each the organization's own fundraiser. */
const ELSEWHERE = [
  { name: "PayPal", brand: "paypal", href: "https://www.paypal.com/US/fundraiser/charity/5746449" },
  { name: "GoFundMe", brand: "gofundme", href: "https://gofund.me/53fa3b5aa" },
] as const;

/** The organization's Zelle tag, paid to from a bank's app. */
const ZELLE = "wikisubmission";

/** The ways a contribution is paid, as the footnote of Your contribution shows their marks. */
const PAID_BY = [
  { brand: "applepay", name: "Apple Pay" },
  { brand: "visa", name: "Visa" },
  { brand: "mastercard", name: "Mastercard" },
  { brand: "bitcoin", name: "Bitcoin" },
] as const;

/** The up-right arrow at a linked row's trailing edge: the row leads to another page. */
// In a box as wide as the copy button's target, so every trailing glyph stands in one column.
const arrow = (
  <span className="inline-flex size-hit-xs shrink-0 items-center justify-center">
    <ArrowOutGlyph color="tertiary" aria-hidden />
  </span>
);

/**
 * The donate page, in the reading column: a contribution once or monthly on Stripe's own pages,
 * which take the amount and the payment, then the other ways to contribute, and the organization's
 * particulars with its records. Nothing is paid on this site.
 */
export default function Donate() {
  return (
    <Page
      className="under-bars"
      backdrop="lantern"
      header={
        <PageHeader
          title="Donate"
          lede={`${site.name} is free to read and share. Your contribution keeps it that way.`}
        />
      }
    >
      <JsonLd page={meta} />
      <VStack spacing="xl" width="reading">
        <VStack as="section" spacing="md" aria-labelledby="contribution">
          <Text as="h2" id="contribution" font="heading">
            Your contribution
          </Text>
          <HStack wrap>
            <ButtonLink
              variant="primary"
              size="large"
              href={STRIPE.monthly}
              target="_blank"
              rel="noreferrer"
            >
              Contribute monthly
              <ArrowOutGlyph aria-hidden />
            </ButtonLink>
            <ButtonLink size="large" href={STRIPE.once} target="_blank" rel="noreferrer">
              Contribute once
              <ArrowOutGlyph aria-hidden />
            </ButtonLink>
          </HStack>
          {/* The ways a contribution is paid, as marks in the third ink: the footnote of the section. */}
          <HStack
            spacing="sm"
            role="img"
            aria-label={`Paid by ${PAID_BY.map((p) => p.name).join(", ")}`}
          >
            {PAID_BY.map((p) => (
              <BrandGlyph key={p.brand} brand={p.brand} size="lg" color="tertiary" />
            ))}
          </HStack>
          {/* The terms of a contribution, as one footnote under the marks. */}
          <VStack spacing="sm">
            <Text font="caption">
              {site.name} is a U.S.-based {site.legal.status} (EIN {site.legal.ein}). Donations are
              fully tax-deductible to the extent permitted by law.
            </Text>
            <Text font="caption">
              Our financial statements are published{" "}
              <TextLink href={site.transparency}>every month</TextLink>. Funds go first to
              maintaining existing infrastructure and operations, and what remains to active
              community needs. We want every dollar to count in the cause of God.
            </Text>
            <Text font="caption">
              <strong>
                Donations do not purchase, unlock, or provide any in‑app features or content.
              </strong>{" "}
              For questions, write to{" "}
              <TextLink href={`mailto:${site.contact}`}>{site.contact}</TextLink>.
            </Text>
          </VStack>
        </VStack>
        <VStack as="section" spacing="md" aria-labelledby="elsewhere">
          <Text as="h2" id="elsewhere" font="heading">
            Other ways to contribute
          </Text>
          <Facts label="Other ways to contribute">
            {ELSEWHERE.map((e) => (
              <Fact
                key={e.name}
                name={e.name}
                href={e.href}
                target="_blank"
                rel="noreferrer"
                accessory={
                  <HStack spacing="sm" className="ms-auto shrink-0 ps-sm">
                    <BrandGlyph brand={e.brand} size="sm" />
                    {arrow}
                  </HStack>
                }
              >
                {new URL(e.href).hostname.replace(/^www\./, "")}
              </Fact>
            ))}
            <Fact
              name="Zelle"
              accessory={
                <HStack spacing="sm" className="ms-auto shrink-0 ps-sm">
                  <BrandGlyph brand="zelle" size="sm" />
                  <CopyText text={ZELLE} label="Copy the Zelle tag" />
                </HStack>
              }
            >
              {ZELLE}
            </Fact>
          </Facts>
        </VStack>
        {/* Where the contributions go, said by the records and the rules the nonprofit keeps. */}
        <VStack as="section" spacing="md" aria-labelledby="records">
          <Text as="h2" id="records" font="heading">
            Public records
          </Text>
          <GroupDirectory
            compact
            group={{
              ...legalGroup,
              links: legalGroup.links.filter(
                (l) => l.href === site.transparency || l.href === site.bylaws,
              ),
            }}
          />
        </VStack>
      </VStack>
    </Page>
  );
}
