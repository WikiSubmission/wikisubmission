import { site } from "@ws/site";
import { Grid, Page, PageHeader, Text, VStack } from "@ws/ui";
import type { ReactNode } from "react";
import { AndroidButton } from "../../components/android-button";
import { AppStoreBadge } from "../../components/app-store-badge";
import { ReadingDevices } from "../../components/devices";
import { DiscordBotButton } from "../../components/discord-bot-button";
import { JsonLd } from "../../lib/meta/json-ld";
import { type PageMeta, pageMeta } from "../../lib/meta/page-meta";
import { homedGroup } from "../../lib/site-groups";

const group = homedGroup("scripture");

const meta: PageMeta = {
  kind: "page",
  title: "Apps",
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

/** One app under its name; its badge carries its mark, so the name stands without one. */
function App({ id, name, children }: { id: string; name: string; children: ReactNode }) {
  return (
    <VStack as="section" spacing="md" alignment="leading" aria-labelledby={id}>
      <Text as="h2" id={id} font="heading">
        {name}
      </Text>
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
          <App id="ios" name="iPhone and iPad">
            <AppStoreBadge />
          </App>
          <App id="android" name="Android">
            <AndroidButton />
          </App>
          <App id="discord" name="Discord bot">
            <DiscordBotButton />
          </App>
        </VStack>
        <VStack width="status" className="w-full justify-self-center">
          <ReadingDevices />
        </VStack>
      </Grid>
    </Page>
  );
}
