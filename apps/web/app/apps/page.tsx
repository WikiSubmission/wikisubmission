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
import { AndroidButton } from "../../components/android-button";
import { AppStoreBadge } from "../../components/app-store-badge";
import { ReadingDevices } from "../../components/devices";
import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";

const meta: PageMeta = {
  kind: "page",
  title: "Apps",
  description:
    "Get WikiSubmission for iPhone and iPad or add our bot to your Discord server. The Android app is coming soon.",
  path: site.apps,
  image: { kind: "apps" },
  imageAlt: "The app on iPad and iPhone",
  breadcrumbs: [
    ["Library", site.library],
    ["Apps", site.apps],
  ],
};
export const metadata = pageMeta(meta);

function App({
  id,
  brand,
  name,
  children,
}: {
  id: string;
  brand: BrandId;
  name: string;
  children: ReactNode;
}) {
  return (
    <VStack as="section" spacing="md" alignment="leading" aria-labelledby={id}>
      <HStack spacing="sm">
        <BrandGlyph brand={brand} size="lg" />
        <Text as="h2" id={id} font="heading">
          {name}
        </Text>
      </HStack>
      {children}
    </VStack>
  );
}

export default function Apps() {
  return (
    <Page
      header={<PageHeader title="Apps" lede={`Free, open-source, from the ${site.name} team.`} />}
      backdrop="meridians"
    >
      <JsonLd page={meta} />
      <Grid cols={2} spacing="xl" alignment="center">
        <VStack spacing="xl">
          <App id="ios" brand="apple" name="iPhone and iPad">
            <AppStoreBadge />
          </App>
          <App id="android" brand="android" name="Android">
            <AndroidButton />
          </App>
          <App id="discord" brand="discord" name="Discord bot">
            <ButtonLink href={site.discordBot} target="_blank" rel="noreferrer">
              Add to a server
              <ArrowOutGlyph aria-hidden />
            </ButtonLink>
          </App>
        </VStack>
        <VStack width="status" className="w-full justify-self-center">
          <ReadingDevices />
        </VStack>
      </Grid>
    </Page>
  );
}
