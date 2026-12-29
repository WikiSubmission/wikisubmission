// The One flow chapter of the brand page: what a dashboard page is made of in place of a form.
import { Artwork, HStack, Text, VStack } from "@ws/ui";
import {
  CardTabsDemo,
  InPlaceDemo,
  LineDemo,
  PicksDemo,
  PlayDemo,
  SetupDemo,
  StagesDemo,
  StatementDemo,
  WaveformDemo,
} from "../demos";
import { Chapter, Specimen, Specimens } from "./parts";

export function FlowChapter() {
  return (
    <Chapter
      id="flow"
      lede="A page that is one thing and one line to change it with, in place of a sheet of fields. What can be changed says so at rest: a wash and a pencil."
    >
      <VStack spacing="xl">
        <Specimen name="Line">
          <LineDemo />
        </Specimen>
        <Specimens>
          <Specimen name="Statement">
            <StatementDemo />
          </Specimen>
          <Specimen name="InPlaceText">
            <InPlaceDemo />
          </Specimen>
        </Specimens>
        <Specimen name="PickTiles, PickTile and PickAdd">
          <PicksDemo />
        </Specimen>
        <Specimen name="CardTabs, CardTab and CardTabAdd">
          <CardTabsDemo />
        </Specimen>
        <Specimens>
          <Specimen name="Setup, SetupChoice and SetupText">
            <SetupDemo />
          </Specimen>
          <Specimen name="Stages">
            <StagesDemo />
          </Specimen>
        </Specimens>
        <Specimen name="Waveform">
          <WaveformDemo />
        </Specimen>
        <Specimens>
          <Specimen name="PlayButton, variant">
            <PlayDemo />
          </Specimen>
          <Specimen name="Artwork, drawing and making">
            <HStack spacing="md">
              <Artwork src={null} seed="one" drawing={{ kind: "waves", tone: "amber" }} />
              <Artwork src={null} seed="two" drawing={{ kind: "rays", tone: "plum" }} />
              <Artwork src={null} seed="two" drawing={{ kind: "rays", tone: "plum" }} making />
              <Text as="span" font="subhead" color="tertiary">
                Being recorded
              </Text>
            </HStack>
          </Specimen>
        </Specimens>
      </VStack>
    </Chapter>
  );
}
