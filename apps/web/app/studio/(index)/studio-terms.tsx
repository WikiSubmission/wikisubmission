"use client";

import { site } from "@ws/site";
import { Text, TextLink } from "@ws/ui";
import { useEffect, useRef } from "react";
import { TERMS_ID } from "../../../lib/studio";
import { StudioSection } from "../studio-section";

/**
 * What anyone may do with what is here, one default for all of it. A file's page links to it, and
 * the page streams in after the address has changed, so it brings itself into view once it is there.
 */
export function StudioTerms() {
  const at = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.location.hash === `#${TERMS_ID}`) at.current?.scrollIntoView();
  }, []);
  return (
    <div ref={at} id={TERMS_ID} className="scroll-mt-bars">
      <StudioSection id="studio-terms" title="Terms">
        <Text width="reading">
          Everything here is free to use in your own projects. Change it as you need, and credit
          whoever the file names. A file with other terms says so on its page. To ask about one,
          write to <TextLink href={`mailto:${site.contact}`}>{site.contact}</TextLink>.
        </Text>
      </StudioSection>
    </div>
  );
}
