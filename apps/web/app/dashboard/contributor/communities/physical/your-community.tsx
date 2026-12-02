import "server-only";

import { ButtonLink, HStack, VStack } from "@ws/ui";
import { Peek } from "../../../../../components/communities/peek";
import { YOUR_COMMUNITY } from "../../../../../content/communities";
import type { Viewer } from "../../../../../lib/auth/server";
import { countryName } from "../../../../../lib/communities/time";
import { communityChoices } from "../../../../../lib/dashboard/communities";
import { accountCity } from "../../../../../lib/practices/city";
import { Group } from "../../../_frame/tab-page";
import { communityHref } from "../links";
import { community } from "../reads";
import { ChooseCommunity } from "./choose-community";

/**
 * Your community, the first thing on Physical: one large card, its name and its state and country
 * on its own picture where it has one, opening its sheet, where its contacts and addresses are
 * kept, with Manage at its foot, the primary button that opens that sheet, and Change beside it
 * to change or leave the community, the chooser offering None while there is one to leave. Where
 * the viewer belongs to no community yet, nothing is drawn and the list leads the page.
 */
export async function YourCommunity({ viewer }: { viewer: Viewer }) {
  const id = viewer.community;
  const [c, choices, city] = await Promise.all([
    id ? community(id) : null,
    communityChoices(),
    accountCity(viewer),
  ]);
  // The chooser leads with the communities near the city the viewer keeps.
  const here = city ? { latitude: city.latitude, longitude: city.longitude } : null;
  // Nothing of the viewer's stands over everyone's list until they have a community; one is
  // chosen on Profile or the public Communities page.
  if (!c) return null;
  // The state and the country; the city is the community's name above it.
  const where = [c.region, countryName(c.country)].filter(Boolean).join(", ") || "Not placed";
  return (
    <Group id="yours" title={YOUR_COMMUNITY.title}>
      <VStack width="sheet" className="w-full">
        <Peek
          large
          href={communityHref(c.id)}
          title={c.name}
          line={where}
          image={c.image_url}
          action={
            <HStack spacing="xs">
              <ButtonLink href={communityHref(c.id)} variant="primary">
                Manage
              </ButtonLink>
              <ChooseCommunity
                viewer={viewer.id}
                value={c.id}
                label={YOUR_COMMUNITY.change}
                choices={choices}
                here={here}
              />
            </HStack>
          }
        />
      </VStack>
    </Group>
  );
}
