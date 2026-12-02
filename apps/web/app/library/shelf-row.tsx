import type { LibraryTile } from "@ws/db";
import { ChevronGlyph, NavLink, Shelf, Text, VStack } from "@ws/ui";
import { WorkCard } from "../../components/library/work-card";
import { SHELF_SIZE, shelfLook } from "../../lib/library/labels";

/**
 * A shelf as a row that scrolls sideways under its name, its works drawn by the shelf's look
 * (`shelfLook`, the look most of its works take). A series' name, given an `href`, is the way in
 * to the whole series, with a chevron; a section's own name is a plain heading, since the
 * Library's bar is the way to a section. `level` is its heading's place: a section's own shelf
 * stands at the section's size, a series a step beneath.
 */
export function ShelfRow({
  title,
  href,
  works,
  level = "series",
}: {
  title: string;
  href?: string;
  works: ReadonlyArray<LibraryTile>;
  level?: "section" | "series";
}) {
  const font = level === "section" ? "title" : "heading";
  const look = shelfLook(works);
  return (
    <VStack spacing="md">
      <Text as={level === "section" ? "h2" : "h3"} font={font}>
        {href ? (
          <NavLink
            href={href}
            font={font}
            color="primary"
            className="inline-flex items-baseline gap-xs rounded-control"
          >
            {title}
            {/* At the heading's own scale, as the app's section headings draw it. */}
            <ChevronGlyph color="tertiary" className="heading-chevron" aria-hidden />
          </NavLink>
        ) : (
          title
        )}
      </Text>
      <Shelf label={title} size={SHELF_SIZE[look]}>
        {works.map((work) => (
          <WorkCard key={work.id} work={work} look={look} shelfTitle={title} />
        ))}
      </Shelf>
    </VStack>
  );
}
