// The Controls chapter of the brand page.
import {
  Button,
  ButtonLink,
  CopyGlyph,
  GlyphButton,
  GlyphLink,
  Help,
  HStack,
  InfoGlyph,
  Section,
  Select,
  ShareGlyph,
  Text,
  VStack,
} from "@ws/ui";
import { ChipsDemo, FieldsDemo, MenuDemo, SegmentedDemo, SettingsDemo, WaitsDemo } from "../demos";
import { Chapter, Specimen, Specimens } from "./parts";

export function ControlsChapter() {
  return (
    <Section id="controls" treatment="band" aria-labelledby="controls-title">
      <Chapter
        id="controls"
        note="Capsules, 32 tall unless large or small. Glass, with the accent kept for the one action that leads and for a live state. The press grows and lights filled controls only."
      />
      <VStack spacing="xl">
        <Specimen
          name="Button"
          usage='<Button>  <Button variant="primary">  <Button variant="glass">  <Button destructive>  <Button size="large">  <Button size="small">'
          note="Bordered is the default, the panel with its hairline. Primary is tinted glass, one per view. Glass floats over the page, a picture or a bar. Destructive keeps its variant and inks the label."
        >
          <VStack>
            <HStack wrap>
              <Button>Cancel</Button>
              <Button variant="primary">Save</Button>
              <Button variant="glass">Listen</Button>
              <Button destructive>Remove</Button>
              <Button disabled>Disabled</Button>
              <ButtonLink href="/quran">As a link</ButtonLink>
            </HStack>
            <HStack wrap>
              <Button size="large" variant="primary">
                Read the Quran
              </Button>
              <Button size="large">Our belief</Button>
              <Button size="small">Revert</Button>
              <Button size="small" destructive>
                Discard
              </Button>
            </HStack>
          </VStack>
        </Specimen>
        <Specimens cols={3}>
          <Specimen
            name="Chip and ChipGroup"
            usage='<Chip selected count={248} onDismiss={...} size="small">'
            note="A filter that narrows or toggles: the panel with its hairline, prominent glass once it holds the state. Counts stay secondary."
          >
            <ChipsDemo />
          </Specimen>
          <Specimen
            name="Segmented"
            usage='<Segmented aria-label="Reading mode" size="large">'
            note="A view of one thing, never an action, so no accent: the chosen segment is a lens of the card surface on the floating glass."
          >
            <VStack alignment="leading">
              <SegmentedDemo />
              <SegmentedDemo size="large" />
            </VStack>
          </Specimen>
          <Specimen
            name="Select"
            usage='<Select aria-label="Role" size="large">'
            note="The system's pop-up button: a capsule in the fill, the list that opens is the platform's own."
          >
            <HStack wrap>
              <Select aria-label="Role" defaultValue="developer">
                <option value="member">Member</option>
                <option value="developer">Developer</option>
                <option value="admin">Admin</option>
              </Select>
              <Select aria-label="Order" defaultValue="relevance" size="large">
                <option value="relevance">Most relevant</option>
                <option value="book">Book order</option>
              </Select>
            </HStack>
          </Specimen>
          <Specimen
            name="GlyphButton and GlyphLink"
            usage='<GlyphButton aria-label="Copy">  <GlyphLink href variant="glass">'
            note="A 32 round target with no fill, the second ink turning to the first on hover, for a row of actions on an object. Glass to float over a page or a sheet."
          >
            <HStack>
              <GlyphButton aria-label="Copy">
                <CopyGlyph />
              </GlyphButton>
              <GlyphButton aria-label="Share">
                <ShareGlyph />
              </GlyphButton>
              <GlyphLink href="#controls" aria-label="About this verse">
                <InfoGlyph />
              </GlyphLink>
              <GlyphButton aria-label="Share" variant="glass">
                <ShareGlyph />
              </GlyphButton>
            </HStack>
          </Specimen>
          <Specimen
            name="Switch, Checkbox and DisclosureGroup"
            usage="<Switch aria-label checked onChange>  <Checkbox checked onChange>  <DisclosureSwitch label>"
            note="A switch acts at once; a checkbox agrees to a sentence before a Save. The group lists settings as the system does, a switch or a disclosure a row."
          >
            <SettingsDemo />
          </Specimen>
          <Specimen
            name="Fields"
            usage="<SearchField value onChange>  <Input>  <TextArea rows={3}>"
            note="44 tall, the same height empty, filled and focused. A hairline at rest, the accent hairline on focus, no glow. The search capsule keeps its clear slot."
          >
            <FieldsDemo />
          </Specimen>
          <Specimen
            name="PickerButton and Menu"
            usage="<PickerButton open>  <Menu anchor open onClose>"
            note="A bar's picker, and the small card of two to six choices that floats from it. A set worth a page is a sheet."
          >
            <MenuDemo />
          </Specimen>
          <Specimen
            name="Help"
            usage='<Help label="Daily limit">...</Help>'
            note="A short explanation beside a label, in a popover on hover, focus or a tap."
          >
            <HStack spacing="xs">
              <Text as="span" font="label-sm">
                Daily limit
              </Text>
              <Help label="Daily limit">
                How many answers an account may ask for in a day. Resets at midnight UTC.
              </Help>
            </HStack>
          </Specimen>
          <Specimen
            name="Waits"
            usage='<ThinkingStar label="Loading">  <ThinkingStar size="large" messages={[...]}>'
            note="The nineteen-pointed star draws its one line and lets go. There is no spinner and no skeleton. Messages only for a long wait."
          >
            <WaitsDemo />
          </Specimen>
        </Specimens>
      </VStack>
    </Section>
  );
}
