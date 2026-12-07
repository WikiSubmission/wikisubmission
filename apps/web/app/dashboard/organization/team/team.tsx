"use client";

import { EmptyState, HStack, MemberCard, PersonTile, Sheet, Text, VStack } from "@ws/ui";
import { useState } from "react";
import { roleLabel } from "../../../../lib/dashboard/roles";
import { firstName } from "../../../../lib/names";
import { JoinedWith } from "../../_frame/joined-with";
import type { TeamPerson } from "./reads";

/**
 * The team in one run from the leading edge, wrapping, highest rank first and then by name, each
 * a `PersonTile`: the picture over the first name and the role, the tile growing with a longer
 * name before it cuts it short, and named in full for assistive tech. A person opens their card
 * in the middle of the screen, titled Team since the card names them: the member card with their community's
 * picture across its band, their role and how long they have been here, and their few words beneath. It only reads; a person changes
 * their own on their account, and an admin anyone's in Members.
 */
export function Team({ people }: { people: TeamPerson[] }) {
  const [shown, setShown] = useState<TeamPerson | null>(null);
  if (!people.length) return <EmptyState>No one on the team yet.</EmptyState>;
  return (
    <>
      <HStack spacing="lg" alignment="top" wrap>
        {people.map((p) => (
          <PersonTile
            key={p.id}
            name={p.name}
            shown={firstName(p.name)}
            avatar={p.avatar}
            caption={roleLabel(p.role)}
            aria-label={`${p.name}, ${roleLabel(p.role)}`}
            onClick={() => setShown(p)}
          />
        ))}
      </HStack>
      <Sheet open={shown !== null} onClose={() => setShown(null)} anchor="center" title="Team">
        {shown ? (
          <VStack spacing="md">
            <MemberCard
              seed={shown.id}
              name={shown.name}
              avatar={shown.avatar}
              roleLabel={roleLabel(shown.role)}
              // The team's read carries no sign-in providers, so the date stands alone.
              since={<JoinedWith since={shown.since} providers={[]} prefix="Since" />}
              backdrop={shown.community?.image}
            />
            {shown.bio ? <Text>{shown.bio}</Text> : null}
          </VStack>
        ) : null}
      </Sheet>
    </>
  );
}
