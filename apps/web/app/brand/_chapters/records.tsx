// The Lists and records chapter of the brand page.
import {
  ButtonLink,
  CheckSeal,
  EmptyState,
  HStack,
  List,
  Pagination,
  Row,
  Text,
  VStack,
} from "@ws/ui";
import {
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
    <Chapter
      id="records"
      lede="A reader's index is a List of Rows. Choices in a sheet are an OptionList. Records that are many and change are a Table; what one thing is, Facts."
    >
      <VStack spacing="xl">
        <Specimens>
          <Specimen name="List and Row">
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
          <Specimen name="OptionList and Option">
            <OptionsDemo />
          </Specimen>
        </Specimens>
        <Specimen name="Table and TableRow">
          <TableDemo />
        </Specimen>
        <Specimens>
          <Specimen name="Facts and Fact">
            <FactsDemo />
          </Specimen>
          <VStack spacing="xl">
            <Specimen name="Pagination">
              <Pagination page={2} pages={10} previous="/brand?sample=1" next="/brand?sample=3" />
            </Specimen>
            <Specimen name="EmptyState">
              <EmptyState action={<ButtonLink href="/library">Browse the Library</ButtonLink>}>
                No resources in this collection yet.
              </EmptyState>
            </Specimen>
            <Specimen name="Toast">
              <ToastDemo />
            </Specimen>
            <Specimen name="CheckSeal">
              <HStack spacing="xs">
                <CheckSeal />
                <Text as="span">On for one device.</Text>
              </HStack>
            </Specimen>
            <Specimen name="RefreshButton">
              <RefreshDemo />
            </Specimen>
            <Specimen name="Breadcrumbs">
              <BreadcrumbsDemo />
            </Specimen>
            <Specimen name="Breadcrumbs, heading">
              <BreadcrumbsDemo heading />
            </Specimen>
          </VStack>
        </Specimens>
      </VStack>
    </Chapter>
  );
}
