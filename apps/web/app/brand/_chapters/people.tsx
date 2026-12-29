// The People chapter of the brand page.
import { Avatar, HStack, MemberCard, PersonTile } from "@ws/ui";
import { Chapter, Specimen, Specimens } from "./parts";

export function PeopleChapter() {
  return (
    <Chapter
      id="people"
      lede="A person is a circle, a pass, or a tile. The same person is always the same color."
    >
      <Specimens>
        <Specimen name="Avatar">
          <HStack spacing="md" alignment="bottom">
            <Avatar name="Daniel Reed" size="small" />
            <Avatar name="Grace Miller" />
            <Avatar name="Samuel Hart" size="large" />
            <Avatar name="Emma Clarke" size="extraLarge" />
          </HStack>
        </Specimen>
        <Specimen name="MemberCard">
          <MemberCard
            seed="grace"
            name="Grace Miller"
            email="member@example.test"
            roleLabel="Admin"
            since="Since Sep 26, 2026"
            href="#people"
          />
        </Specimen>
        <Specimen name="PersonTile">
          <HStack spacing="md" wrap>
            <PersonTile name="Samuel Hart" shown="Samuel" caption="Treasurer" />
            <PersonTile name="Grace Miller" caption="Board" href="#people" />
          </HStack>
        </Specimen>
      </Specimens>
    </Chapter>
  );
}
