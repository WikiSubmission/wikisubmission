import { site } from "@ws/site";
import {
  Card,
  CheckGlyph,
  DocumentGlyph,
  Grid,
  MailGlyph,
  PersonGlyph,
  Text,
  TextLink,
  VStack,
} from "@ws/ui";
import { TERMS_ID, termsGuidance } from "../../../lib/studio";
import { StudioSection } from "../studio-section";
import { ArriveAt } from "./arrive-at";

/** Each kind's glyph, the one its mark wears on a file, in the order of `termsGuidance`. */
const GLYPHS = [PersonGlyph, CheckGlyph, MailGlyph, DocumentGlyph];

/**
 * What anyone may do with what is here: the default for all of it, then what each kind of terms a
 * work can state asks.
 */
export function StudioTerms() {
  return (
    <div id={TERMS_ID} className="scroll-mt-bars">
      <ArriveAt id={TERMS_ID} />
      <StudioSection id="studio-terms" title="Terms">
        <Text width="reading">
          Everything here is free to use in your own projects. Change it as you need, and credit
          whoever the file names. A file with other terms says so on its page. To ask about one,
          write to <TextLink href={`mailto:${site.contact}`}>{site.contact}</TextLink>.
        </Text>
        <Grid cols={2}>
          {termsGuidance.map(([name, says], i) => {
            const Glyph = GLYPHS[i] ?? DocumentGlyph;
            return (
              <Card key={name} padding="lg">
                <VStack spacing="xs" alignment="leading">
                  <Glyph aria-hidden color="secondary" />
                  <Text as="h3" font="label">
                    {name}
                  </Text>
                  <Text color="secondary">{says}</Text>
                </VStack>
              </Card>
            );
          })}
        </Grid>
      </StudioSection>
    </div>
  );
}
