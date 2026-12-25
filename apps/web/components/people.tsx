import { Avatar, HStack, Text } from "@ws/ui";
import type { Person } from "../lib/collaborators";

/** People in a line, each name after their picture, or the letter that stands for one. */
export const PeopleNames = ({ people }: { people: readonly Person[] }) =>
  people.map(({ name, avatar }) => (
    <HStack key={name} spacing="xs">
      <Avatar name={name} src={avatar} size="small" />
      <span>{name}</span>
    </HStack>
  ));

/** Who worked on something, on its page. In a table of facts, `PeopleNames` alone beside its name. */
export function People({ people }: { people: readonly Person[] }) {
  if (!people.length) return null;
  return (
    <HStack role="group" aria-label="Collaborators" spacing="sm" wrap>
      <Text as="span" color="secondary">
        Collaborators
      </Text>
      <PeopleNames people={people} />
    </HStack>
  );
}
