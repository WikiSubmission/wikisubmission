// The Grammar chapter of the brand page.
import { Fact, Facts, Section } from "@ws/ui";
import { Chapter } from "./parts";

export function GrammarChapter() {
  return (
    <Section id="grammar" treatment="band" aria-labelledby="grammar-title">
      <Chapter
        id="grammar"
        note="One vocabulary across every primitive, named as SwiftUI names it, so a prop learned on one is known on all. The default is never written."
      />
      <Facts label="Grammar">
        <Fact name="Size">
          small, regular (the default), large; extraLarge where a primitive is not a control
        </Fact>
        <Fact name="Variant">
          bordered (the default), primary (the one action that leads), glass (what floats);
          destructive is a flag
        </Fact>
        <Fact name="Alignment">
          leading, center, trailing across; top, center, bottom, baseline, stretch along
        </Fact>
        <Fact name="State">selected for the one chosen, live for what plays or is read now</Fact>
        <Fact name="Section">treatment page or band; padding sm, md or lg</Fact>
        <Fact name="Spacing">xs 6, sm 10 (the default), md 16, lg 28, xl 40</Fact>
        <Fact name="Links">
          an href inside the site renders the router's link, from one LinkProvider at the root; as
          names the element only when it is not that
        </Fact>
        <Fact name="Tiles">
          every ink on a tile is the tile's white, so words there pass no color
        </Fact>
        <Fact name="Lint">
          fails on a written default, a raw role or ink in an app, a max-width, and as=Link
        </Fact>
      </Facts>
    </Section>
  );
}
