import { NavLink, Text, VStack } from "@ws/ui";
import { communityHref } from "../../links";

/** The communities a shared record is linked to, each a link to its sheet. */
export function LinkedTo({ communities }: { communities: Array<{ id: string; name: string }> }) {
  if (!communities.length) return <Text color="secondary">None.</Text>;
  return (
    <VStack spacing="xs" alignment="leading">
      {communities.map((c) => (
        <NavLink key={c.id} href={communityHref(c.id)} font="label-sm" color="accent">
          {c.name}
        </NavLink>
      ))}
    </VStack>
  );
}
