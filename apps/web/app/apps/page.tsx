import { site } from "@ws/site";
import {
  ArrowOutGlyph,
  BrandGlyph,
  type BrandId,
  ButtonLink,
  Grid,
  HStack,
  Page,
  PageHeader,
  Text,
  VStack,
} from "@ws/ui";
import type { ReactNode } from "react";
import { AppStoreBadge } from "../../components/app-store-badge";
import { ReadingDevices } from "../../components/devices";
import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";

const meta: PageMeta = {
  kind: "page",
  title: "Apps",
  description:
    "The WikiSubmission app for iPhone and iPad, with the Quran, prayer times, and the Library, and our bot for the Discord servers you manage.",
  path: site.apps,
  image: { kind: "apps" },
  imageAlt: "The app on iPad and iPhone",
  breadcrumbs: [
    ["Library", site.library],
    ["Apps", site.apps],
  ],
};
export const metadata = pageMeta(meta);

/** One thing to install: its platform's mark beside its name, a line on it, and how to get it. */
function App({
  id,
  brand,
  name,
  children,
  action,
}: {
  id: string;
  brand: BrandId;
  name: string;
  children: ReactNode;
  action: ReactNode;
}) {
  return (
    <VStack as="section" spacing="sm" aria-labelledby={id}>
      <HStack spacing="sm">
        <BrandGlyph brand={brand} size="lg" />
        <Text as="h2" id={id} font="heading">
          {name}
        </Text>
      </HStack>
      <Text>{children}</Text>
      <div className="pt-xs">{action}</div>
    </VStack>
  );
}

/**
 * What we make to install, across the column: the iOS app on the App Store with the iPad and the
 * iPhone at a sura beside its words, then the Discord bot, each under its platform's mark. A
 * platform not yet live is not shown, as the site map keeps a planned link.
 */
export default function Apps() {
  return (
    <Page
      header={<PageHeader title="Apps" lede={`Free, open-source, from the ${site.name} team.`} />}
      backdrop="meridians"
    >
      <JsonLd page={meta} />
      <VStack spacing="xl">
        <Grid cols={2} spacing="xl" alignment="center">
          <App id="ios" brand="apple" name="iPhone and iPad" action={<AppStoreBadge />}>
            The Quran, prayer times, the Library, communities and music, made for iOS.
          </App>
          <VStack width="status" className="w-full justify-self-center">
            <ReadingDevices />
          </VStack>
        </Grid>
        {/* Two columns for one, so the bot's words keep the width of the app's above them. */}
        <Grid cols={2} spacing="xl">
          <App
            id="discord"
            brand="discord"
            name="Discord"
            action={
              <ButtonLink href={site.discordBot} target="_blank" rel="noreferrer">
                Add to a server
                <ArrowOutGlyph aria-hidden />
              </ButtonLink>
            }
          >
            The WikiSubmission bot, for a server you manage.
          </App>
        </Grid>
      </VStack>
    </Page>
  );
}
