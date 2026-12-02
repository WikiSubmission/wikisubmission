// The Color chapter of the brand page.
import { Grid, HStack, Section, Text, VStack } from "@ws/ui";
import { Chapter, t } from "./parts";

export function ColorChapter() {
  return (
    <Section id="color" aria-labelledby="color-title">
      <Chapter
        id="color"
        note="Apple's system backgrounds, label tiers, separators and fills, light and dark. Surfaces are solid with a gloss; a ghost surface is a bug."
      />
      <Grid cols={3} base={2} spacing="sm">
        {Object.entries(t.color).map(([name, v]) => (
          <HStack key={name} spacing="sm" alignment="top">
            <span className="flex shrink-0 overflow-hidden rounded-control border border-hairline-1">
              <span className="size-hit" style={{ backgroundColor: v.light }} />
              <span className="size-hit" style={{ backgroundColor: v.dark }} />
            </span>
            <VStack spacing="xs" className="min-w-0">
              <Text as="span" font="label-sm">
                {name}
              </Text>
              <Text as="span" font="caption" className="truncate tabular-nums">
                {v.light.replace(/\s/g, "")}
              </Text>
              <Text as="span" font="caption" className="truncate tabular-nums">
                {v.dark.replace(/\s/g, "")}
              </Text>
            </VStack>
          </HStack>
        ))}
      </Grid>
    </Section>
  );
}
