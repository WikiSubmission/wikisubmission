import { site } from "@ws/site";
import { ButtonLink, Fact, Facts, MailGlyph, Text, VStack } from "@ws/ui";
import { DEFAULT_TERMS, TERMS_ID, TERMS_TYPES, termsGuidance } from "../../../lib/studio";
import { StudioSection } from "../studio-section";
import { ArriveAt } from "./arrive-at";

/**
 * What anyone may do with what is here: that each file has terms of its own, then the types they
 * come in, under a heading that says so, in the panel a file's own facts are in.
 */
export function StudioTerms() {
  return (
    <div id={TERMS_ID} className="scroll-mt-bars">
      <ArriveAt id={TERMS_ID} />
      <StudioSection
        id="studio-terms"
        title="Terms"
        lede={`Each file has its own terms, shown on its page. Most are ${DEFAULT_TERMS.toLowerCase()}.`}
      >
        <VStack spacing="sm">
          <Text as="h3" font="heading">
            {TERMS_TYPES}
          </Text>
          <Facts label={TERMS_TYPES}>
            {termsGuidance.map(([name, says]) => (
              <Fact key={name} name={name}>
                {says}
              </Fact>
            ))}
          </Facts>
        </VStack>
        <ButtonLink as="a" variant="glass" className="self-start" href={`mailto:${site.contact}`}>
          <MailGlyph aria-hidden />
          Ask a question
        </ButtonLink>
      </StudioSection>
    </div>
  );
}
