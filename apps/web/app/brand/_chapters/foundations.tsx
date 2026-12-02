// The Foundations chapter of the brand page.
import { Button, Card, Grid, HStack, Pill, Section, Text, TextLink } from "@ws/ui";
import { Mark } from "../../../components/mark";
import { Chapter, Specimen, t } from "./parts";

export function FoundationsChapter() {
  return (
    <Section id="foundations" aria-labelledby="foundations-title">
      <Chapter id="foundations" note={t.identity.philosophy} />
      <Grid cols={3} spacing="xl" alignment="top">
        <Specimen
          name="Mark"
          note="A pencil drawing in two appearances, shown by the page's, never inverted. It appears once, small, never as a backdrop."
        >
          <Card className="flex items-center justify-center" padding="lg">
            <Mark size={160} alt="WikiSubmission mark: a crescent moon holding a tree" priority />
          </Card>
        </Specimen>
        <Specimen name="Ground" note={t.identity.ground}>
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
              A <TextLink href="#foundations">link in prose</TextLink>
            </Text>
          </HStack>
        </Specimen>
      </Grid>
    </Section>
  );
}
