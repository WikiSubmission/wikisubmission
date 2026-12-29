// The Color chapter of the brand page.
import { Button, Grid, HStack, Pill, Text, TextLink, VStack } from "@ws/ui";
import { Chapter, Specimen, Specimens, t } from "./parts";

export function ColorChapter() {
  return (
    <Chapter id="color" lede={t.identity.ground}>
      <VStack spacing="xl">
        <Specimens>
          <Specimen name="Ground">
            <Grid cols={2} base={2} spacing="xs">
              {(["page", "band", "panel", "card"] as const).map((name) => (
                <HStack key={name} spacing="xs">
                  <span
                    className="size-icon-lg shrink-0 rounded-control border border-hairline-1"
                    style={{ backgroundColor: `var(--color-${name})` }}
                  />
                  <Text as="span" font="subhead">
                    {name}
                  </Text>
                </HStack>
              ))}
            </Grid>
          </Specimen>
          <Specimen name="Accent" note={t.identity["accent-rule"]}>
            <HStack wrap>
              <Button variant="primary">The one that leads</Button>
              <Pill tone="live">Playing</Pill>
              <Text as="span">
                A <TextLink href="#color">link in prose</TextLink>
              </Text>
            </HStack>
          </Specimen>
        </Specimens>
        <Grid cols={3} lg={4} base={2} spacing="md">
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
      </VStack>
    </Chapter>
  );
}
