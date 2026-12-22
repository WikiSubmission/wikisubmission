import { VStack } from "@ws/ui";
import type { ReactNode } from "react";
import { requireTool } from "../../../_frame/access";
import { AddRecord } from "../../../_frame/add-record";
import { EditGate } from "../../../_frame/edit-gate";
import { RecordSheet } from "../../../_frame/record-sheet";
import { TrailAside } from "../../../_frame/tool-panel";
import { addCommunity } from "../actions/community";
import { suggestAddresses } from "../actions/locations";
import { physicalViews } from "../links";
import { allVicinities, communities, contactsEverywhere, locationsEverywhere } from "../reads";
import { AddressesByRegion } from "./addresses-by-region";
import { CommunityTable } from "./community-table";
import { ContactsByRegion } from "./contacts-by-region";
import { VicinitiesList } from "./vicinities-list";
import { PhysicalViews } from "./views";
import { YourCommunity } from "./your-community";

/**
 * Physical: your community at a glance first, where the viewer has one, then four views, chosen beneath it: Communities (the
 * places), Contacts and Locations by region, and Vicinities, as the base, a record's sheet over them. A
 * place is added from Add community at the trail's trailing end, typing a city that Google suggests
 * and places, which sets its area as it is added.
 */
export default async function PhysicalLayout({ children }: { children: ReactNode }) {
  const { tool, viewer } = await requireTool("physical");
  // Each view's count, from the same reads its list makes (cached for the request).
  const [places, people, addresses, wider] = await Promise.all([
    communities(),
    contactsEverywhere(),
    locationsEverywhere(),
    allVicinities(),
  ]);
  // A grant of an area or of every area lets the list add one; each area asks for itself at its
  // heading, so the trail carries no Request to edit of its own.
  return (
    <EditGate concern="communities" asksInList>
      <TrailAside>
        <AddRecord
          label="Add community"
          field="City"
          note="Choose a city from the suggestions. You can add locations and contacts next."
          placeholder="Los Angeles"
          suggest={suggestAddresses}
          primary
          add={addCommunity}
        />
      </TrailAside>
      <RecordSheet
        tool={tool}
        views={physicalViews}
        base={
          <VStack spacing="lg">
            <YourCommunity viewer={viewer} />
            <PhysicalViews
              counts={[places.length, people.length, addresses.length, wider.length]}
              communities={<CommunityTable />}
              contacts={<ContactsByRegion />}
              addresses={<AddressesByRegion />}
              vicinities={<VicinitiesList />}
            />
          </VStack>
        }
      >
        {children}
      </RecordSheet>
    </EditGate>
  );
}
