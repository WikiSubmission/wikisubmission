// The Lists and records chapter of the brand page.
import {
  ButtonLink,
  CheckSeal,
  EmptyState,
  HStack,
  List,
  Pagination,
  Row,
  Section,
  Text,
  VStack,
} from "@ws/ui";
import {
  BarsDemo,
  BreadcrumbsDemo,
  FactsDemo,
  OptionsDemo,
  RefreshDemo,
  TableDemo,
  ToastDemo,
} from "../demos";
import { Chapter, Specimen, Specimens } from "./parts";

export function RecordsChapter() {
  return (
    <Section id="records" aria-labelledby="records-title">
      <Chapter
        id="records"
        note="A reader's index is a List of Rows. Choices in a sheet are an OptionList. Records that are many and change are a Table; what one thing is, Facts."
      />
      <VStack spacing="xl">
        <Specimens>
          <Specimen
            name="List and Row"
            usage="<List><Row leading title meta trailing leader live href>"
            note="The index register: 44 minimum, a leading number, the title with its meta beneath, a trailing figure. Live is the accent wash."
          >
            <List>
              <Row
                leading={1}
                title="The Key"
                meta="Al-Fatehah"
                trailing={7}
                leader
                href="/quran/1"
              />
              <Row
                leading={2}
                title="The Heifer"
                meta="Al-Baqarah"
                trailing={286}
                leader
                href="/quran/2"
              />
              <Row
                leading={3}
                title="The Amramites"
                trailing="Playing"
                live
                leader
                href="/quran/3"
              />
            </List>
          </Specimen>
          <Specimen
            name="OptionList and Option"
            usage="<OptionList><Option title subtitle selected onClick>  <Option title value opens>"
            note="The interface face, the subtitle beneath the title and never beside it, the check at the end in its kept slot. A row that opens shows its value and a chevron."
          >
            <OptionsDemo />
          </Specimen>
        </Specimens>
        <Specimen
          name="Table and TableRow"
          usage="<Table label columns expandable footer><TableRow cells selected onSelect detail href>"
          note="A real table, columns declared once. A row is a link, opens a detail, is a choice, or holds controls; a row that failed says so in words. Rows 36 on a desk and 44 on a phone; the hairlines never move; wide columns go on a phone."
        >
          <TableDemo />
        </Specimen>
        <Specimens>
          <Specimen
            name="Facts and Fact"
            usage="<Facts label><Fact name detail href>"
            note="Each value beside its name, in a column as wide as the longest. With detail a fact is a setting; with href the row is one link."
          >
            <FactsDemo />
          </Specimen>
          <VStack spacing="xl">
            <Specimen
              name="Pagination"
              usage="<Pagination page pages previous next>"
              note="Previous and Next keep their place; a direction with no page is disabled. The scroll stays where it is."
            >
              <Pagination page={2} pages={10} previous="/brand?sample=1" next="/brand?sample=3" />
            </Specimen>
            <Specimen
              name="EmptyState"
              usage="<EmptyState action>"
              note="The same cutout as an empty table: one sentence, and where useful the action that fills the list."
            >
              <EmptyState
                action={
                  <ButtonLink href="/dashboard/contributor/library">Browse resources</ButtonLink>
                }
              >
                No resources in this collection yet.
              </EmptyState>
            </Specimen>
            <Specimen
              name="Toast"
              usage="const { toast, show } = useToast()"
              note="What came of an act, at the foot of the viewport in floating glass, for four seconds; the danger tone leads with the alert glyph."
            >
              <ToastDemo />
            </Specimen>
            <Specimen
              name="CheckSeal"
              usage="<CheckSeal />"
              note="A standing condition that is as it should be, beside its words: the success seal with a white check."
            >
              <HStack spacing="xs">
                <CheckSeal />
                <Text as="span">On for one device.</Text>
              </HStack>
            </Specimen>
            <Specimen
              name="RefreshButton"
              usage="<RefreshButton onRefresh after>"
              note="Beside the line that says when a self-updating readout was read: it fades in once the reading has stood a few seconds and turns once each press."
            >
              <RefreshDemo />
            </Specimen>
            <Specimen
              name="Breadcrumbs"
              usage="<Breadcrumbs items trailing>"
              note="Where the reader is, as the trail of places that holds it. The last step is the page's heading."
            >
              <BreadcrumbsDemo />
            </Specimen>
            <Specimen
              name="Breadcrumbs, heading"
              usage="<Breadcrumbs heading items trailing>"
              note="A panel's head: the parents in a small row, the place's own name beneath in the title role, the mark at the end of its line."
            >
              <BreadcrumbsDemo heading />
            </Specimen>
          </VStack>
        </Specimens>
        <Specimen
          name="Bars"
          usage="<Bars label bars caption>"
          note="One series, read by pointing: the pointed bar reads out above the plot, a press holds it. The accent for a value, the fill for none, the danger ink for a fault."
        >
          <BarsDemo />
        </Specimen>
      </VStack>
    </Section>
  );
}
