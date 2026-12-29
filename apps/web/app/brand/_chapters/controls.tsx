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
  Select,
  ShareGlyph,
  Text,
  VStack,
} from "@ws/ui";
import { ChipsDemo, FieldsDemo, MenuDemo, SegmentedDemo, SettingsDemo, WaitsDemo } from "../demos";
import { Chapter, Specimen, Specimens } from "./parts";

export function ControlsChapter() {
  return (
    <Chapter
      id="controls"
      lede="Capsules, 32 tall unless large or small. Glass, with the accent kept for the one action that leads and for a live state."
    >
      <VStack spacing="xl">
        <Specimen name="Button">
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
        <Specimens>
          <Specimen name="Chip and ChipGroup">
            <ChipsDemo />
          </Specimen>
          <Specimen name="Segmented">
            <VStack alignment="leading">
              <SegmentedDemo />
              <SegmentedDemo size="large" />
            </VStack>
          </Specimen>
          <Specimen name="Select">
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
          <Specimen name="GlyphButton and GlyphLink">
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
          <Specimen name="Switch, Checkbox and DisclosureGroup">
            <SettingsDemo />
          </Specimen>
          <Specimen name="Fields">
            <FieldsDemo />
          </Specimen>
          <Specimen name="PickerButton and Menu">
            <MenuDemo />
          </Specimen>
          <Specimen name="Help">
            <HStack spacing="xs">
              <Text as="span" font="label-sm">
                Daily limit
              </Text>
              <Help label="Daily limit">
                How many answers an account may ask for in a day. Resets at midnight UTC.
              </Help>
            </HStack>
          </Specimen>
          <Specimen name="Waits">
            <WaitsDemo />
          </Specimen>
        </Specimens>
      </VStack>
    </Chapter>
  );
}
