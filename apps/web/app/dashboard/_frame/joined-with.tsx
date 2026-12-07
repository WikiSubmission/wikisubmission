import { BrandGlyph, type BrandId, HStack } from "@ws/ui";
import { When } from "./local-time";

/** The providers with a mark of their own; the local email-link account shows none. */
const MARKS: readonly BrandId[] = ["apple", "google"];

/** How a screen reader names each mark. */
const BRAND_NAME: Partial<Record<BrandId, string>> = { apple: "Apple", google: "Google" };

/**
 * When an account began, with the mark of each provider it signs in with after the date: the
 * member card's foot, a directory row's Joined cell and a member's Joined fact all say it the
 * same way. `prefix` puts a word before the date ("Since").
 */
export function JoinedWith({
  since,
  providers,
  prefix,
}: {
  since: string | null | undefined;
  providers: readonly string[];
  prefix?: string;
}) {
  const marks = MARKS.filter((m) => providers.includes(m));
  return (
    <HStack as="span" spacing="xs" wrap>
      {prefix ? `${prefix} ` : null}
      <When iso={since} date empty="Unknown" />
      {marks.map((m) => (
        <BrandGlyph key={m} brand={m} size="text" color="tertiary" aria-label={BRAND_NAME[m]} />
      ))}
    </HStack>
  );
}
