import { site } from "@ws/site";
import {
  ButtonLink,
  Card,
  CheckGlyph,
  DocumentGlyph,
  Grid,
  MailGlyph,
  PersonGlyph,
  Text,
  VStack,
} from "@ws/ui";
import { DEFAULT_TERMS, TERMS_ID, TERMS_TYPES, termsGuidance } from "../../../lib/studio";
import { StudioSection } from "../studio-section";
import { ArriveAt } from "./arrive-at";

/** Each kind's glyph, the one its mark wears on a file, in the order of `termsGuidance`. */
const GLYPHS = [PersonGlyph, CheckGlyph, MailGlyph, DocumentGlyph];

/**
 * What anyone may do with what is here: that each file has terms of its own, then the types they
 * come in, under a heading that says so, and what each asks.
 */
export function StudioTerms() {
  return (
    <div id={TERMS_ID} className="scroll-mt-bars">
      <ArriveAt id={TERMS_ID} />
      <StudioSection id="studio-terms" title="Terms">
        <Text width="reading">
          Each file has its own terms, shown on its page. Most are {DEFAULT_TERMS.toLowerCase()}.
        </Text>
        <VStack spacing="sm">
          <Text as="h3" font="heading">
            {TERMS_TYPES}
          </Text>
          <Grid cols={2}>
            {termsGuidance.map(([name, says], i) => {
              const Glyph = GLYPHS[i] ?? DocumentGlyph;
              return (
                <Card key={name} padding="lg">
                  <VStack spacing="xs" alignment="leading">
                    <Glyph aria-hidden color="secondary" />
                    <Text as="h4" font="label">
                      {name}
                    </Text>
                    <Text color="secondary">{says}</Text>
                  </VStack>
                </Card>
              );
            })}
          </Grid>
        </VStack>
        <ButtonLink as="a" variant="glass" className="self-start" href={`mailto:${site.contact}`}>
          <MailGlyph aria-hidden />
          Ask a question
        </ButtonLink>
      </StudioSection>
    </div>
  );
}
