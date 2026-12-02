// The People chapter of the brand page.
import { Avatar, HStack, MemberCard, PersonTile, Section } from "@ws/ui";
import { Chapter, Specimen, Specimens } from "./parts";

export function PeopleChapter() {
  return (
    <Section id="people" aria-labelledby="people-title">
      <Chapter
        id="people"
        note="A person is a circle, a pass, or a tile. The same person is always the same color."
      />
      <Specimens cols={3}>
        <Specimen
          name="Avatar"
          usage='<Avatar name src size="large">'
          note="The provider's picture over a monogram in a tile tone the name picks. Small 24, regular 32, large 44, extraLarge 96. The name always sits beside it."
        >
          <HStack spacing="md" alignment="bottom">
            <Avatar name="Rashad Khalifa" size="small" />
            <Avatar name="Maryam Ali" />
            <Avatar name="Yusuf Adams" size="large" />
            <Avatar name="Noor Haddad" size="extraLarge" />
          </HStack>
        </Specimen>
        <Specimen
          name="MemberCard"
          usage="<MemberCard seed name email roleLabel since href>"
          note="A person as a pass: a band in a tile tone with its star, the picture stepping down over it, the role as a quiet pill. With href the whole card opens the account."
        >
          <MemberCard
            seed="rashad"
            name="Rashad Khalifa"
            email="member@example.test"
            roleLabel="Admin"
            since="Since Sep 26, 2026"
            href="#people"
          />
        </Specimen>
        <Specimen
          name="PersonTile"
          usage="<PersonTile name shown caption>"
          note="A person on a page of people: the large picture over the name and one line, centered. A button that opens them, or a link."
        >
          <HStack spacing="md" wrap>
            <PersonTile name="Rashad Khalifa" shown="Rashad" caption="Founder" />
            <PersonTile name="Maryam Ali" caption="Board" href="#people" />
          </HStack>
        </Specimen>
      </Specimens>
    </Section>
  );
}
