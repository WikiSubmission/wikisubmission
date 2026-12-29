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
  Shelf,
  Text,
  TileLink,
  ToneBanner,
  VStack,
} from "@ws/ui";
import { Chapter, Specimen, Specimens } from "./parts";

export function SurfacesChapter() {
  return (
    <Chapter
      id="surfaces"
      lede="One container: a card of frosted glass, edged by light. A tile is a card whose geometry or tone is its surface, and whose words pass no color."
    >
      <VStack spacing="xl">
        <Specimens>
          <Specimen name="Card">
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
          <Specimen name="CardLink and CardTitle">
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
          <Specimen name="ToneBanner and Meter">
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
        <Specimen name="TileLink">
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
        <Specimen name="Geometry and Shelf">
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
    </Chapter>
  );
}
