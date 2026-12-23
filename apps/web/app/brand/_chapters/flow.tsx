// The One flow chapter of the brand page: what a dashboard page is made of in place of a form.
import { Artwork, HStack, Section, Text, VStack } from "@ws/ui";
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
    <Section id="flow" aria-labelledby="flow-title">
      <Chapter
        id="flow"
        note="A page that is one thing and one line to change it with, in place of a sheet of fields. What can be changed says so at rest: a wash and a pencil."
      />
      <VStack spacing="xl">
        <Specimen
          name="Line"
          usage='<Line label placeholder value onChange onSend action="Make it" note accessory leads>'
          note="The one place a person says what they want. At the head it makes; at the foot of the window (placement) it changes the page, or answers what a word asks."
        >
          <LineDemo />
        </Specimen>
        <Specimens>
          <Specimen
            name="Statement"
            usage="<Statement parts={[...]} open onPress>"
            note="What a thing is, as a sentence. A word that changes carries a pencil, one that leads a chevron, one still needed asks in the accent."
          >
            <StatementDemo />
          </Specimen>
          <Specimen
            name="InPlaceText"
            usage='<InPlaceText label value onSave font="page-title">'
            note="A name or a run of words edited where it stands. Leaving it saves, Escape puts it back."
          >
            <InPlaceDemo />
          </Specimen>
        </Specimens>
        <Specimen
          name="PickTiles, PickTile and PickAdd"
          usage="<PickTiles label><PickTile label picture selected plays onSelect><PickAdd label onSelect>"
          note="One of a set chosen by its picture. The chosen one rounds into a circle and the rest step back; the row never moves. Under the pointer a tile swells, lights and starts to round."
        >
          <PicksDemo />
        </Specimen>
        <Specimen
          name="CardTabs, CardTab and CardTabAdd"
          usage="<CardTabs label><CardTab href picture label note selected><CardTabAdd label onSelect>"
          note="The switch among a few things that each have more to say than a name. The chosen one is filled, a raised gray in dark, and what follows is its own."
        >
          <CardTabsDemo />
        </Specimen>
        <Specimens>
          <Specimen
            name="Setup, SetupChoice and SetupText"
            usage="<Setup label><SetupText label value onChange placeholder settled><SetupChoice label value options onChange>"
            note="What a thing is made with, seen before it is made and opened again to make another from it. Every answer is in sight, and what is left empty says what happens, with a check where that is an answer."
          >
            <SetupDemo />
          </Specimen>
          <Specimen
            name="Stages"
            usage="<Stages label stages={[{ label, state, since, usual }]}>"
            note="Work made in steps. The one under way fills at the pace it usually takes and never ends by itself."
          >
            <StagesDemo />
          </Specimen>
        </Specimens>
        <Specimen
          name="Waveform"
          usage="<Waveform peaks duration at onSeek parts part onPart>"
          note="A recording drawn as it sounds, where the recording is the work. Its parts are named beneath it and pointed at by a press."
        >
          <WaveformDemo />
        </Specimen>
        <Specimens>
          <Specimen
            name="PlayButton, variant"
            usage='<PlayButton>  <PlayButton variant="ink">  <PlayButton variant="quiet">'
            note="The accent leads a player. Ink is for a page whose accent is another act, quiet for one of several recordings."
          >
            <PlayDemo />
          </Specimen>
          <Specimen
            name="Artwork, drawing and making"
            usage="<Artwork drawing={{ kind, tone }}>  <Artwork making />"
            note="A piece without a picture wears the drawing of the set it belongs to."
          >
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
    </Section>
  );
}
