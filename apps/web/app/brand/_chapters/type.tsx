// The Type chapter of the brand page.
import type { TypeRole } from "@ws/tokens";
import { ArabicInline, Grid, List, Section, Text, VStack } from "@ws/ui";
import { ARABIC, Chapter, SAMPLE, Specimen, t } from "./parts";

export function TypeChapter() {
  return (
    <Section id="type" treatment="band" aria-labelledby="type-title">
      <Chapter
        id="type"
        note="Fifteen roles, called by name and never by size. Each names an Apple text style, so iOS scales it with Dynamic Type."
      />
      <VStack spacing="md">
        <Specimen
          name="Text"
          usage='<Text font="title" color="secondary" weight="medium" width="reading">'
        />
        <List variant="plain">
          {Object.entries(t.type).map(([role, def]) => (
            <Grid key={role} cols={4} spacing="sm" alignment="baseline" className="py-sm">
              <Text as="span" font="caption">
                {role} · {def.face} {def.size}/{def.lineHeight} {def.weight}
                {"style" in def ? ` ${def.style}` : ""}
              </Text>
              <Text as="span" font={role as TypeRole} className="md:col-span-3">
                {def.face === "arabic" ? ARABIC : SAMPLE}
              </Text>
            </Grid>
          ))}
        </List>
        <Grid cols={4} spacing="md">
          {Object.entries(t.face).map(([name, f]) => (
            <VStack key={name} spacing="xs">
              <Text as="span" font="label-sm">
                {name}
              </Text>
              <Text font="caption">{f.job}</Text>
              <Text font="caption">floor {f.floor}</Text>
            </VStack>
          ))}
        </Grid>
        <Specimen
          name="ArabicInline"
          usage="<ArabicInline>...</ArabicInline>"
          note="Arabic inside a line of other text, at a touch above the surrounding size, in its own direction."
        >
          <Text>
            The first word is <ArabicInline>بِسْمِ</ArabicInline>, read from the right.
          </Text>
        </Specimen>
      </VStack>
    </Section>
  );
}
