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

/**
 * One thing to install: its name over its badge, and at the row's end the code that opens the same
 * page on a phone. On a phone there is nothing to scan, so the badge takes the row's end.
 */
function Download({
  id,
  name,
  code,
  children,
}: {
  id: string;
  name: string;
  code?: StaticImageData;
  children: ReactNode;
}) {
  return (
    <HStack
      as="section"
      spacing="md"
      className="justify-between py-md md:py-lg"
      aria-labelledby={id}
    >
      <HStack
        spacing="md"
        className="flex-1 justify-between md:flex-col md:items-start md:justify-start"
      >
        <Text as="h2" id={id} font="label" color="primary">
          {name}
        </Text>
        {children}
      </HStack>
      {code ? (
        <Image src={code} alt="" className="hidden size-32 shrink-0 rounded-control md:block" />
      ) : null}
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
        <Card padding="none" className="divide-y divide-hairline-1 px-md md:px-lg">
          <Download id="ios" name="iPhone and iPad" code={appStoreCode}>
            <AppStoreBadge />
          </Download>
          <Download id="android" name="Android" code={googlePlayCode}>
            <GooglePlayBadge />
          </Download>
          <Download id="discord" name="Discord bot">
            <DiscordBotButton />
          </Download>
        </Card>
        <VStack width="status" className="w-full justify-self-center">
          <ReadingDevices />
        </VStack>
      </Grid>
    </Page>
  );
}
