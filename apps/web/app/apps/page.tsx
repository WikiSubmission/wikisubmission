import { site } from "@ws/site";
import { Card, Grid, HStack, Page, PageHeader, Text, VStack } from "@ws/ui";
import Image, { type StaticImageData } from "next/image";
import type { ReactNode } from "react";
import { ReadingDevices } from "../../components/devices";
import { AppStoreBadge, DiscordBotButton, GooglePlayBadge } from "../../components/store-badges";
import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";
import { homedGroup } from "../../lib/site-groups";
import appStoreCode from "./app-store.svg";
import googlePlayCode from "./google-play.svg";

const group = homedGroup("scripture");

const meta: PageMeta = {
  kind: "page",
  title: "Apps",
  shareTitle: "The WikiSubmission apps",
  description:
    "Get WikiSubmission for iPhone, iPad and Android, or add our bot to your Discord server.",
  path: site.apps,
  image: { kind: "apps" },
  imageAlt: "The app on iPad and iPhone",
  breadcrumbs: [
    [group.label, group.home],
    ["Apps", site.apps],
  ],
};
export const metadata = pageMeta(meta);

function Download({
  id,
  name,
  code,
  children,
}: {
  id: string;
  name: string;
  code: StaticImageData;
  children: ReactNode;
}) {
  return (
    <HStack as="section" spacing="md" className="justify-between md:flex-col" aria-labelledby={id}>
      <Text as="h2" id={id} font="label" color="primary">
        {name}
      </Text>
      <Image src={code} alt="" className="hidden h-auto w-2/3 rounded-control md:block" />
      {children}
    </HStack>
  );
}

export default function Apps() {
  return (
    <Page
      width="wide"
      header={
        <PageHeader title="Apps" lede={`Read the Quran with ${site.name}. Free and open source.`} />
      }
      backdrop="meridians"
    >
      <JsonLd page={meta} />
      <Grid cols={1} lg={2} spacing="xl" alignment="center">
        <VStack width="sheet" className="w-full justify-self-center">
          <Card padding="none" className="p-md md:p-lg">
            <VStack spacing="lg">
              <Grid cols={2} spacing="lg">
                <Download id="ios" name="iPhone and iPad" code={appStoreCode}>
                  <AppStoreBadge />
                </Download>
                <Download id="android" name="Android" code={googlePlayCode}>
                  <GooglePlayBadge />
                </Download>
              </Grid>
              <HStack
                as="section"
                aria-labelledby="discord"
                className="justify-between border-t border-hairline-1 pt-lg"
              >
                <Text as="h2" id="discord" font="label" color="primary">
                  Discord bot
                </Text>
                <DiscordBotButton />
              </HStack>
            </VStack>
          </Card>
        </VStack>
        <VStack width="status" className="w-full justify-self-center">
          <ReadingDevices />
        </VStack>
      </Grid>
    </Page>
  );
}
