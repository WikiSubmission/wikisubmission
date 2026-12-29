// The Type chapter of the brand page.
import type { TypeRole } from "@ws/tokens";
import { ArabicInline, Grid, List, Text, VStack } from "@ws/ui";
import { ARABIC, Chapter, SAMPLE, Specimen, t } from "./parts";

export function TypeChapter() {
  return (
    <Chapter
      id="type"
      lede="Type is called by role, never by size. Each role names an Apple text style, so iOS scales it with Dynamic Type."
    >
      <VStack spacing="md">
        <List variant="plain">
          {Object.entries(t.type).map(([role, def]) => (
            <VStack key={role} spacing="xs" className="py-sm">
              <Text as="span" font="caption">
                {role} · {def.face} {def.size}/{def.lineHeight} {def.weight}
                {"style" in def ? ` ${def.style}` : ""}
              </Text>
              <Text as="span" font={role as TypeRole}>
                {def.face === "arabic" ? ARABIC : SAMPLE}
              </Text>
            </VStack>
          ))}
        </List>
        <Grid cols={3} spacing="lg">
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
        <Specimen name="ArabicInline">
          <Text>
            The first word is <ArabicInline>بِسْمِ</ArabicInline>, read from the right.
          </Text>
        </Specimen>
      </VStack>
    </Chapter>
  );
}
