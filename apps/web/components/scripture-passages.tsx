import { ChevronGlyph, Grid, NavLink, Text, VStack } from "@ws/ui";
import { passages } from "../content/scripture";

export function ScripturePassages() {
  return (
    <VStack spacing="md">
      <Text as="h2" id="passages-title" font="hero" className="scroll-mt-hit-lg">
        In the scriptures' own words
      </Text>
      <div className="divide-y divide-hairline-1 border-t border-hairline-1">
        {passages.map((p) => (
          <Grid
            as="figure"
            cols={2}
            key={p.cite}
            spacing="md"
            className="py-lg md:py-xl last:pb-0 md:gap-x-xl"
          >
            <Text as="figcaption" font="heading" className="md:col-span-2">
              {p.href ? (
                <NavLink href={p.href} font="heading" color="primary" className="gap-xs">
                  {p.cite}
                  <ChevronGlyph aria-hidden className="heading-chevron" />
                </NavLink>
              ) : (
                p.cite
              )}
            </Text>
            <Text as="blockquote" font="quote">
              {p.translation}
            </Text>
            {p.original ? (
              <Text
                font={p.lang === "ar" ? "arabic" : "reading"}
                color="secondary"
                dir={p.dir ?? "ltr"}
                lang={p.lang}
                className="md:text-right"
              >
                {p.original}
              </Text>
            ) : null}
          </Grid>
        ))}
      </div>
    </VStack>
  );
}
