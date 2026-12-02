// The Space and motion chapter of the brand page.
import { Grid, HStack, Section, Text, VStack } from "@ws/ui";
import { Chapter, Specimen, t } from "./parts";

export function SpaceChapter() {
  return (
    <Section id="space" aria-labelledby="space-title">
      <Chapter
        id="space"
        note="Four UI radii, one hairline, three icon sizes, and a spacing scale named by size. Motion is six durations and two springs; Reduce Motion removes all of it."
      />
      <Grid cols={3} spacing="xl" alignment="top">
        <Specimen name="Spacing" usage='<VStack spacing="md" padding="lg">'>
          <VStack as="ul" spacing="xs">
            {(["xs", "sm", "md", "lg", "xl"] as const).map((name) => (
              <HStack as="li" key={name}>
                <span
                  className="h-icon-sm shrink-0 rounded-control bg-accent-wash"
                  style={{ width: t.space[name] }}
                />
                <Text as="span" font="subhead">
                  {name} {t.space[name]}
                </Text>
              </HStack>
            ))}
          </VStack>
        </Specimen>
        <Specimen
          name="Radii and lines"
          note={`hairline ${t.hairline} · icons ${Object.values(t.icon).join(", ")} · widths ${Object.entries(
            t.screen,
          )
            .filter(([k]) => k !== "note")
            .map(([k, v]) => `${k} ${v}`)
            .join(", ")}`}
        >
          <HStack alignment="bottom" wrap>
            {Object.entries(t.radius).map(([name, px]) => (
              <VStack spacing="xs" alignment="center" key={name}>
                <span
                  className="size-hit border border-hairline-2 bg-panel"
                  style={{ borderRadius: px }}
                />
                <Text as="span" font="caption">
                  {name} {px}
                </Text>
              </VStack>
            ))}
          </HStack>
        </Specimen>
        <Specimen
          name="Motion"
          note={`press ${t.motion.press.scale} (${t.motion.press["scale-web"]} with a pointer), entrances rise ${t.motion.enter.rise}`}
        >
          <VStack as="ul" spacing="xs">
            {Object.entries(t.motion.duration).map(([name, d]) => (
              <HStack as="li" alignment="baseline" key={name}>
                <Text as="span" font="subhead" className="min-w-hit whitespace-nowrap tabular-nums">
                  {d.ms} ms
                </Text>
                <Text as="span" font="caption">
                  {name} · {d.use}
                </Text>
              </HStack>
            ))}
          </VStack>
        </Specimen>
      </Grid>
    </Section>
  );
}
