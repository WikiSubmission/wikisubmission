import "server-only";

import { EmptyState, Grid, Text, VStack } from "@ws/ui";
import { Peek } from "../../components/communities/peek";
import { YOUR_COMMUNITY } from "../../content/communities";
import type { PublicCommunity } from "../../lib/communities";
import { cityOf, stateOf } from "../../lib/communities/labels";
import { countryName } from "../../lib/communities/time";
import type { CommunityViewer } from "../../lib/communities/viewer";
import { communityChoices } from "../../lib/dashboard/communities";
import { ChooseCommunity } from "../dashboard/contributor/communities/physical/choose-community";

/**
 * A signed-in Submitter's own community at the head of the places, as the app's list sets it: one
 * large card, its city and where it is on its own picture where it has one, opening its page, with
 * Change at its foot, the chooser Physical in the dashboard draws. Without one, the sentence and
 * the way to choose, as Practices stands with no city.
 */
export async function YourCommunity({
  viewer,
  all,
}: {
  viewer: CommunityViewer;
  all: PublicCommunity[];
}) {
  const choices = await communityChoices();
  const mine = all.find((c) => c.id === viewer.community);
  const choose = (label: string, value: string) => (
    <ChooseCommunity
      viewer={viewer.id}
      value={value}
      label={label}
      choices={choices}
      here={viewer.here}
    />
  );
  return (
    <VStack as="section" spacing="md" aria-labelledby="your-community">
      <Text as="h2" id="your-community" font="title">
        {YOUR_COMMUNITY.title}
      </Text>
      {mine ? (
        // The width of a community's tile in the rows below, not the page's: across a desk the
        // one card stretched into a banner.
        <Grid cols={2} lg={3}>
          <Peek
            large
            href={`/communities/${mine.id}`}
            title={cityOf(mine)}
            line={[stateOf(mine), countryName(mine.country)].filter(Boolean).join(", ")}
            image={mine.image_url}
            action={choose(YOUR_COMMUNITY.change, mine.id)}
          />
        </Grid>
      ) : (
        <EmptyState action={choose(YOUR_COMMUNITY.choose, viewer.community ?? "")}>
          {YOUR_COMMUNITY.empty}
        </EmptyState>
      )}
    </VStack>
  );
}
