// The Surfaces chapter of the brand page.
import {
  BookGlyph,
  Card,
  CardLink,
  CardTitle,
  GEOMETRY_KINDS,
  GEOMETRY_TONES,
  Grid,
  Meter,
  Section,
  Shelf,
  Text,
  TileLink,
  ToneBanner,
  VStack,
} from "@ws/ui";
import { Chapter, Specimen, Specimens } from "./parts";

export function SurfacesChapter() {
  return (
    <Section id="surfaces" treatment="band" aria-labelledby="surfaces-title">
      <Chapter
        id="surfaces"
        note="One container: glass over the content behind it, with a hairline edge. A tile is a card whose geometry or tone is its surface, and whose words pass no color."
      />
      <VStack spacing="xl">
        <Specimens cols={3}>
          <Specimen
            name="Card"
            usage='<Card padding="lg">'
            note="Corners 20, a hairline, a gloss. Never a drop shadow. Inside a white panel it takes the inset tone."
          >
            <Card padding="lg">
              <VStack spacing="xs">
                <Text as="span" font="caption">
                  2:255 · Sura 2 of 114
                </Text>
                <Text as="span" font="heading">
                  The Heifer
                </Text>
                <Text font="subhead">
                  GOD: there is no other god besides Him, the Living, the Eternal.
                </Text>
              </VStack>
            </Card>
          </Specimen>
          <Specimen
            name="CardLink and CardTitle"
            usage="<CardLink href><CardTitle>"
            note="The whole card is the link. Hover darkens the edge and quiets the name a step; it never scales."
          >
            <CardLink href="/quran/2" className="flex items-baseline gap-sm">
              <Text as="span" font="subhead" color="tertiary" className="ordinal-column">
                2
              </Text>
              <VStack as="span" spacing="xs" className="min-w-0 flex-1">
                <CardTitle>The Heifer</CardTitle>
                <Text as="span" font="caption">
                  Al-Baqarah
                </Text>
              </VStack>
              <Text as="span" font="subhead" color="tertiary">
                286
              </Text>
            </CardLink>
          </Specimen>
          <Specimen
            name="ToneBanner and Meter"
            usage='<ToneBanner tone="teal" label>  <Meter label value max>'
            note="A record's own page opens in the tone its card wore. The meter is a balance on a tile."
          >
            <ToneBanner tone="teal" label="of 40 today">
              <Text as="span" font="numeral">
                28
              </Text>
              <Text as="span" font="subhead">
                Answers left
              </Text>
              <Meter label="Answers left" value={28} max={40} />
            </ToneBanner>
          </Specimen>
        </Specimens>
        <Specimen
          name="TileLink"
          usage='<TileLink seed href intensity="fill">  <TileLink seed href plain>  <TileLink seed href dots>  <TileLink seed href caption={...}>'
          note="A card that is one link with its geometry behind the words and no edge. A fill tile inks its words white; a line tile keeps the card's fill; plain is the tone alone, for a set of doors. The seed picks the pattern, the tone and the corner."
        >
          <VStack>
            <Grid cols={4} base={2} spacing="sm">
              <TileLink
                seed="fill-example"
                intensity="fill"
                href="#surfaces"
                className="aspect-tile flex-col justify-between"
              >
                <Text as="span" font="caption" weight="medium">
                  Fill
                </Text>
                <Text as="span" font="heading">
                  The Heifer
                </Text>
              </TileLink>
              <TileLink
                seed="line-example"
                href="#surfaces"
                className="aspect-tile flex-col justify-between"
              >
                <Text as="span" font="subhead" color="tertiary">
                  2
                </Text>
                <CardTitle>The Heifer</CardTitle>
              </TileLink>
              <TileLink
                seed="plain-example"
                tone="plum"
                intensity="fill"
                plain
                href="#surfaces"
                className="aspect-tile flex-col justify-between"
              >
                <Text as="span" font="heading">
                  Members
                </Text>
              </TileLink>
              <TileLink
                seed="dots-example"
                tone="teal"
                intensity="fill"
                dots
                href="#surfaces"
                className="aspect-tile flex-col justify-end"
              >
                <Text as="span" font="heading">
                  Dots
                </Text>
              </TileLink>
            </Grid>
            <Grid cols={3} spacing="sm">
              <TileLink
                href="/quran"
                seed="caption-example"
                intensity="fill"
                caption={
                  <>
                    <Text as="span" font="heading">
                      Read
                    </Text>
                    <Text as="span" font="subhead">
                      Artwork above, words on their own surface.
                    </Text>
                  </>
                }
              >
                <BookGlyph aria-hidden />
              </TileLink>
            </Grid>
          </VStack>
        </Specimen>
        <Specimen
          name="Geometry and Shelf"
          usage='<Shelf label size="large">  <Geometry seed kind tone intensity="fill">'
          note="Six patterns from nineteen, in six tones. A shelf is one row of cards that scrolls sideways, with a glass arrow at each end on a desk."
        >
          <Shelf label="Geometry">
            {GEOMETRY_KINDS.map((kind, i) => (
              <TileLink
                key={kind}
                seed={`${kind}-${GEOMETRY_TONES[i]}`}
                kind={kind}
                tone={GEOMETRY_TONES[i] ?? "indigo"}
                intensity="fill"
                href="#surfaces"
                className="aspect-square items-end"
              >
                <Text as="span" font="heading">
                  {kind}
                </Text>
              </TileLink>
            ))}
          </Shelf>
        </Specimen>
      </VStack>
    </Section>
  );
}
