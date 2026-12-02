// The Links and marks chapter of the brand page.
import {
  BrandGlyph,
  ChipLink,
  Flag,
  HStack,
  MoreLink,
  NavLink,
  Pill,
  Section,
  Text,
  TextLink,
  VStack,
} from "@ws/ui";
import { Chapter, Specimen, Specimens } from "./parts";

export function LinksChapter() {
  return (
    <Section id="links" aria-labelledby="links-title">
      <Chapter
        id="links"
        note="One inline link, one navigation link, one way to the rest of a set, and the pill that carries a state."
      />
      <Specimens cols={3}>
        <Specimen
          name="TextLink and TextButton"
          usage='<TextLink href>  <TextButton onClick>  <TextLink font="caption">'
          note="Accent and underlined, the same everywhere it appears in copy. The button twin is for an action inside a line."
        >
          <Text color="primary">
            Copy links look like <TextLink href="/quran">this, always</TextLink>, and a verse key
            cited inside a sentence is one too: <TextLink href="/quran/2:255">2:255</TextLink>.
          </Text>
        </Specimen>
        <Specimen
          name="NavLink and MoreLink"
          usage="<NavLink href>  <MoreLink href>"
          note="The navigation link: the second ink at rest, the first on hover, never underlined. MoreLink is a glass button with an arrow, one per row."
        >
          <VStack alignment="leading">
            <HStack spacing="md">
              <NavLink href="/quran">Quran</NavLink>
              <NavLink href="/communities">Communities</NavLink>
              <NavLink href="/nonprofit">Nonprofit</NavLink>
            </HStack>
            <MoreLink href="/quran/chapters">Browse all</MoreLink>
          </VStack>
        </Specimen>
        <Specimen
          name="ChipLink"
          usage='<ChipLink href selected size="small">'
          note="The same capsule as a Chip, as a link: a search to try, a source, a scope that is an address."
        >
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
        <Specimen
          name="Pill"
          usage='<Pill>  <Pill tone="live">  <Pill tone="danger" size="small">'
          note="A state as a tinted capsule. Quiet on the fill; live for what plays or is read now; accent for a real new state; danger and success in their ink on their wash, for the exception alone."
        >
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
        <Specimen
          name="Flag and BrandGlyph"
          usage='<Flag country="US" name="United States">  <BrandGlyph brand="github">'
          note="A flag is one image, never an emoji. A brand is its mark in the current ink, never in the brand's color."
        >
          <HStack spacing="md" wrap>
            <Flag country="US" name="United States" />
            <Flag country="TR" name="Turkey" size="lg" />
            <BrandGlyph brand="github" />
            <BrandGlyph brand="discord" />
            <BrandGlyph brand="youtube" color="tertiary" />
          </HStack>
        </Specimen>
      </Specimens>
    </Section>
  );
}
