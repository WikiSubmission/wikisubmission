"use client";

import { Table, TableRow, VStack } from "@ws/ui";
import { Failure } from "../../../../../../components/failure";
import { addressLines, locationName } from "../../../../../../lib/communities/address";
import { gatheringName, scheduleWords, times } from "../../../../../../lib/communities/time";
import { AddOrLink } from "../../../../_frame/add-or-link";
import { useDragOrder } from "../../../../_frame/drag-order";
import { useEditAccess } from "../../../../_frame/edit-access";
import { addContact, linkContact, reorderContacts } from "../../actions/contacts";
import { addLocation, linkLocation, suggestAddresses } from "../../actions/locations";
import { reorderMeetups } from "../../actions/meetups";
import {
  CHOOSE_ADDRESS,
  type Contact,
  isChosenAddress,
  type Location,
  type Meetup,
} from "../../fields";
import { contactHref, locationHref, meetupHref } from "../../links";
import { AddMeetup } from "./add-meetup";

/** Its Add stands at the end of the section's heading, so the table draws one only while empty. */
interface Headed {
  headed?: boolean;
}

/** Adds a gathering: the pill, or with `glyph` the plus at its section's heading. */
export function MeetupAdd({
  community,
  locations,
  words,
  glyph = false,
}: {
  community: string;
  locations: Location[];
  words: { names: string[]; tags: string[] };
  glyph?: boolean;
}) {
  return (
    <AddMeetup
      community={community}
      locations={locations.map((l) => ({ id: l.id, name: locationName(l) }))}
      names={words.names}
      tags={words.tags}
      glyph={glyph}
    />
  );
}

/** Adds a location or links one another community has, in either form. */
export function LocationAdd({
  community,
  locations,
  every,
  glyph = false,
}: {
  community: string;
  locations: Location[];
  every: Location[];
  glyph?: boolean;
}) {
  const linked = new Set(locations.map((l) => l.id));
  return (
    <AddOrLink
      label="Add a location"
      field="Address"
      placeholder="Street, city"
      choices={every
        .filter((l) => !linked.has(l.id))
        .map((l) => ({ value: String(l.id), label: locationName(l) }))}
      suggest={suggestAddresses}
      chosen={{ accepts: isChosenAddress, hint: CHOOSE_ADDRESS }}
      add={addLocation.bind(null, community)}
      link={linkLocation.bind(null, community)}
      glyph={glyph}
    />
  );
}

/** Adds a contact or links one another community has, in either form. */
export function ContactAdd({
  community,
  contacts,
  every,
  glyph = false,
}: {
  community: string;
  contacts: Contact[];
  every: Contact[];
  glyph?: boolean;
}) {
  const linked = new Set(contacts.map((t) => t.id));
  return (
    <AddOrLink
      label="Add a contact"
      field="Name"
      choices={every
        .filter((t) => !linked.has(t.id))
        .map((t) => ({ value: String(t.id), label: t.name }))}
      add={addContact.bind(null, community)}
      link={linkContact.bind(null, community)}
      glyph={glyph}
    />
  );
}

/**
 * A community's gatherings as a table, each row opening the gathering's page within the sheet:
 * its name (a row from before names by its kind, from `kinds`), when it falls ("Every Friday,
 * 1:00 PM") and where (its place, Online where it has a link to join, or both), with the button that adds one (asking its name, when, where and its tags
 * first) in the cutout while the table is empty and over it after. Each gathering is a row of
 * its own with its own place, so two on one day can part later.
 */
export function MeetupList({
  community,
  meetups,
  kinds,
  locations,
  words,
  headed = false,
}: Headed & {
  community: string;
  meetups: Meetup[];
  kinds: ReadonlyArray<{ value: string; label: string }>;
  locations: Location[];
  /** The names and tags gatherings already use, offered as they are typed. */
  words: { names: string[]; tags: string[] };
}) {
  const pill = <MeetupAdd {...{ community, locations, words }} />;
  const when = (m: Meetup) => `${scheduleWords(m)}, ${times(m)}`;
  const kindOf = (m: Meetup) => kinds.find((k) => k.value === m.kind)?.label ?? m.kind;
  // Dragged into the order the public page and the app list them, as the contacts are.
  const order = useDragOrder(meetups, {
    shape: meetups.map((m) => `${m.id}:${m.name}`).join("|"),
    name: (m) => gatheringName(m, kindOf(m)),
    save: (ids) => reorderMeetups(community, ids),
  });
  // Read only where the viewer holds no grant for this part (`EditGate`): no grip column.
  const draggable = useEditAccess() && meetups.length > 0;
  return (
    <VStack spacing="sm" alignment="leading">
      {meetups.length && !headed ? pill : null}
      <Table
        label="Gatherings"
        columns={[
          ...(draggable ? [{ key: "grip", header: "", kind: "control" as const }] : []),
          { key: "what", header: "Gathering" },
          { key: "when", header: "When", size: "flex", wide: true },
          { key: "where", header: "Where", size: "flex", wide: true },
        ]}
        empty="No gatherings yet."
        emptyAction={pill}
      >
        {order.ordered.map((m) => {
          const at = locations.find((l) => l.id === m.location_id);
          return (
            <TableRow
              key={m.id}
              href={meetupHref(community, m.id)}
              selected={order.landing(m.id)}
              {...(order.dragging === m.id ? { className: "opacity-disabled" } : {})}
              rowProps={draggable ? order.target(m.id) : {}}
              cells={{
                ...(draggable ? { grip: order.grip(m) } : {}),
                what: gatheringName(m, kindOf(m)),
                when: when(m),
                where:
                  [at ? locationName(at) : "", m.url ? "Online" : ""].filter(Boolean).join(", ") ||
                  "Not set",
              }}
            />
          );
        })}
      </Table>
      {order.why ? <Failure why={order.why} /> : null}
    </VStack>
  );
}

/**
 * A community's locations as a table, each row opening the location's page within the sheet,
 * with one button that adds a new one or links one another community has, in the cutout while the
 * table is empty and over it after. The community's sheet and its Locations page both draw it.
 */
export function LocationList({
  community,
  locations,
  every,
  headed = false,
}: Headed & {
  community: string;
  locations: Location[];
  /** Every location, to link one this community does not have. */
  every: Location[];
}) {
  const pill = <LocationAdd {...{ community, locations, every }} />;
  return (
    <VStack spacing="sm" alignment="leading">
      {locations.length && !headed ? pill : null}
      <Table
        label="Locations"
        columns={[
          { key: "name", header: "Location" },
          { key: "rest", header: "Address", size: "flex", wide: true },
        ]}
        empty="No locations yet."
        emptyAction={pill}
      >
        {locations.map((l) => (
          <TableRow
            key={l.id}
            href={locationHref(community, l.id)}
            cells={{
              name: locationName(l) || "Not placed",
              rest: addressLines(l.address).slice(1).join(", "),
            }}
          />
        ))}
      </Table>
    </VStack>
  );
}

/**
 * A community's contacts as a table, each row opening the contact's page within the sheet, in the
 * order the public page and the app list them, dragged into place by their grips (as the shelves
 * and the music are), with one button that adds a new one or links one another community has. A
 * published community shows every contact it has; being live is the community's matter, not a
 * person's.
 */
export function ContactList({
  community,
  contacts,
  every,
  headed = false,
}: Headed & {
  community: string;
  contacts: Contact[];
  /** Every contact, to link one this community does not have. */
  every: Contact[];
}) {
  const order = useDragOrder(contacts, {
    shape: contacts.map((t) => `${t.id}:${t.name}`).join("|"),
    name: (t) => t.name,
    save: (ids) => reorderContacts(community, ids),
  });
  // Read only where the viewer holds no grant for this part (`EditGate`): no grip column.
  const draggable = useEditAccess() && contacts.length > 0;
  const pill = <ContactAdd {...{ community, contacts, every }} />;
  return (
    <VStack spacing="sm" alignment="leading">
      {contacts.length && !headed ? pill : null}
      <Table
        label="Contacts"
        columns={[
          ...(draggable ? [{ key: "grip", header: "", kind: "control" as const }] : []),
          { key: "name", header: "Name" },
          { key: "reach", header: "Reach", size: "flex", wide: true },
        ]}
        empty="No contacts yet."
        emptyAction={pill}
      >
        {order.ordered.map((t) => (
          <TableRow
            key={t.id}
            href={contactHref(community, t.id)}
            selected={order.landing(t.id)}
            {...(order.dragging === t.id ? { className: "opacity-disabled" } : {})}
            rowProps={draggable ? order.target(t.id) : {}}
            cells={{
              ...(draggable ? { grip: order.grip(t) } : {}),
              name: t.name,
              reach: [t.phone, t.email, t.instagram, t.discord].filter(Boolean).join(", "),
            }}
          />
        ))}
      </Table>
      {order.why ? <Failure why={order.why} /> : null}
    </VStack>
  );
}
