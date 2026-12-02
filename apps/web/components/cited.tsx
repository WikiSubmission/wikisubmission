import { CHAPTER_COUNT } from "@ws/quran";
import { Text, TextLink } from "@ws/ui";
import { keyOf } from "../lib/daily";
import { plainState, verseHref } from "../lib/reader/href";

/** Where a verse key ("12:4") opens in the reader, over this page, as every verse cited does. */
export function keyHref(key: string): string | null {
  const at = keyOf(key.trim());
  return at && at.chapter >= 1 && at.chapter <= CHAPTER_COUNT && at.verse >= 1
    ? verseHref(plainState, at.chapter, at.verse)
    : null;
}

/** A verse key as a link into the reader, or as words where it opens nothing. */
export function Cited({
  value,
  font = "subhead",
}: {
  value: string;
  font?: "subhead" | "caption";
}) {
  const href = keyHref(value);
  return href ? (
    <TextLink href={href} font={font}>
      {value}
    </TextLink>
  ) : (
    <Text as="span" font={font} color="primary">
      {value}
    </Text>
  );
}
