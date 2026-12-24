import { Avatar, HStack, Text } from "@ws/ui";
import type { Person } from "../lib/collaborators";

/** Who worked on something, each with their picture where they have an account. */
export function People({ people }: { people: readonly Person[] }) {
  if (!people.length) return null;
  return (
    <HStack role="group" aria-label="Collaborators" spacing="sm" wrap>
      <Text as="span" color="secondary">
        Collaborators
      </Text>
      {people.map(({ name, avatar }) => (
        <HStack key={name} spacing="xs">
          <Avatar name={name} src={avatar} size="small" />
          <Text as="span">{name}</Text>
        </HStack>
      ))}
    </HStack>
  );
}
