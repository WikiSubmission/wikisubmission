// The Figures chapter of the brand page.
import {
  ArrowOutGlyph,
  GEOMETRY_TONES,
  Geometry,
  Grid,
  HStack,
  Section,
  Text,
  TextLink,
  VStack,
} from "@ws/ui";
import { FIGURES, Figure, type FigureName } from "../../../components/figures";
import { Chapter, t } from "./parts";

export function FiguresChapter() {
  return (
    <Section id="figures" treatment="band" aria-labelledby="figures-title">
      <Chapter
        id="figures"
        note={`${t.figure.note} Sizes: hero ${t.figure.hero}, section ${t.figure.section}, card ${t.figure.card}. Alt text describes the scene.`}
      />
      <Grid cols={3} base={2} spacing="lg">
        {(Object.keys(FIGURES) as FigureName[]).map((name) => (
          <HStack spacing="md" key={name} alignment="top">
            <Figure name={name} size="card" className="shrink-0" />
            <VStack spacing="xs" className="min-w-0">
              <Text as="span" font="label-sm">
                {name}
              </Text>
              <Text as="span" font="caption">
                {FIGURES[name].use}
              </Text>
            </VStack>
          </HStack>
        ))}
      </Grid>
      <HStack className="mt-lg" spacing="xs" wrap>
        <Text font="caption">The six tile tones:</Text>
        {GEOMETRY_TONES.map((tone) => (
          <span
            key={tone}
            className="relative isolate size-icon-lg overflow-hidden rounded-control"
            title={tone}
          >
            <Geometry seed={tone} tone={tone} intensity="fill" plain />
          </span>
        ))}
        <TextLink href="/dashboard/developer/ai" font="caption">
          Graphics live in the dashboard
          <ArrowOutGlyph aria-hidden />
        </TextLink>
      </HStack>
    </Section>
  );
}
