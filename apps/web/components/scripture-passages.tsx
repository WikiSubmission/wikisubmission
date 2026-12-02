import { Text, TextLink, VStack } from "@ws/ui";
import { passages } from "../content/scripture";

/**
 * The one message in the scriptures' own words, a section of its own beneath what the site
 * believes: each passage the original script, the translation and the reference, in one reading
 * column parted by hairlines, the first with none above it so the section opens on its heading.
 * The line under the heading names no count: the passages outnumber the books they come from.
 */
export function ScripturePassages() {
  return (
    <VStack spacing="lg">
      <VStack spacing="xs">
        <Text as="h2" id="passages-title" font="hero">
          In the scriptures' own words
        </Text>
        <Text>One message: each passage in its original language beside the translation.</Text>
      </VStack>
      <VStack width="reading">
        {passages.map((p, i) => (
          <VStack
            as="figure"
            key={p.cite}
            spacing="md"
            className={i === 0 ? "pb-lg" : "border-hairline-1 border-t py-lg"}
          >
            {p.original ? (
              <Text
                font={p.lang === "ar" ? "arabic" : "label"}
                color="secondary"
                dir={p.dir ?? "ltr"}
                lang={p.lang}
              >
                {p.original}
              </Text>
            ) : null}
            <Text as="blockquote" font="quote">
              {p.translation}
            </Text>
            <Text as="figcaption" font="subhead" color="tertiary">
              {p.href ? <TextLink href={p.href}>{p.cite}</TextLink> : p.cite}
            </Text>
          </VStack>
        ))}
      </VStack>
    </VStack>
  );
}
