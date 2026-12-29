// The Links and marks chapter of the brand page.
import {
  BrandGlyph,
  ChipLink,
  Flag,
  HStack,
  MoreLink,
  NavLink,
  Pill,
  Text,
  TextLink,
  VStack,
} from "@ws/ui";
import { Chapter, Specimen, Specimens } from "./parts";

export function LinksChapter() {
  return (
    <Chapter
      id="links"
      lede="One inline link, one navigation link, one way to the rest of a set, and the pill that carries a state."
    >
      <Specimens>
        <Specimen name="TextLink and TextButton">
          <Text color="primary">
            Copy links look like <TextLink href="/quran">this, always</TextLink>, and a verse key
            cited inside a sentence is one too: <TextLink href="/quran/2:255">2:255</TextLink>.
          </Text>
        </Specimen>
        <Specimen name="NavLink and MoreLink">
          <VStack alignment="leading">
            <HStack spacing="md">
              <NavLink href="/quran">Quran</NavLink>
              <NavLink href="/communities">Communities</NavLink>
              <NavLink href="/nonprofit">Nonprofit</NavLink>
            </HStack>
            <MoreLink href="/quran/chapters">Browse all</MoreLink>
          </VStack>
        </Specimen>
        <Specimen name="ChipLink">
          <HStack wrap spacing="xs">
            <ChipLink href="/search?q=mercy">mercy</ChipLink>
            <ChipLink href="/search?q=mercy" selected>
              Everything
            </ChipLink>
            <ChipLink href="/quran/2" size="small">
              Sura 2
            </ChipLink>
          </HStack>
        </Specimen>
        <Specimen name="Pill">
          <VStack alignment="leading">
            <HStack wrap spacing="xs">
              <Pill>Published</Pill>
              <Pill tone="live">Reading</Pill>
              <Pill tone="accent">New</Pill>
              <Pill tone="danger">Failed</Pill>
              <Pill tone="success">Indexed</Pill>
            </HStack>
            <Text font="caption" color="secondary">
              Beside a caption it is 16 tall: <Pill size="small">Draft</Pill>{" "}
              <Pill size="small" tone="danger">
                Failed
              </Pill>
            </Text>
          </VStack>
        </Specimen>
        <Specimen name="Flag and BrandGlyph">
          <HStack spacing="md" wrap>
            <Flag country="US" name="United States" />
            <Flag country="TR" name="Turkey" size="lg" />
            <BrandGlyph brand="github" />
            <BrandGlyph brand="discord" />
            <BrandGlyph brand="youtube" color="tertiary" />
          </HStack>
        </Specimen>
      </Specimens>
    </Chapter>
  );
}
