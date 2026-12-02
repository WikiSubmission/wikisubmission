import { AlertGlyph, Fact, Facts, Text } from "@ws/ui";

/** One thing that needs someone: where it is, what is wrong in words, and where it is seen to. */
export interface NeedRow {
  id: string;
  where: string;
  words: string;
  href?: string | undefined;
}

/**
 * What needs someone, wherever the dashboard says it (its Overview, a section's Status): one
 * panel, a row a thing, the alert glyph leading where it is, what is wrong in the danger ink, and
 * the whole row opening where it is seen to. Nothing is drawn when nothing needs anyone.
 */
export function NeedList({ label, needs }: { label: string; needs: readonly NeedRow[] }) {
  if (!needs.length) return null;
  return (
    <Facts label={label}>
      {needs.map((need) => (
        <Fact
          key={need.id}
          name={
            <>
              <AlertGlyph aria-hidden color="danger" className="shrink-0" />
              {need.where}
            </>
          }
          {...(need.href ? { href: need.href } : {})}
        >
          <Text as="span" font="subhead" color="danger" className="break-words">
            {need.words}
          </Text>
        </Fact>
      ))}
    </Facts>
  );
}
