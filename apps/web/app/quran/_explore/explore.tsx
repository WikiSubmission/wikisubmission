import { Section } from "@ws/ui";
import { type BookContents, BookShelves } from "../../../components/book-section";
import { QuranHero } from "./hero";

/** The base stays mounted when a reader opens a sheet and returns to the shelf. */
export function Explore(contents: BookContents) {
  return (
    <main id="content" className="under-bars flex-1">
      <Section padding="sm" backdrop="flourish" place="section-head" fade>
        <BookShelves {...contents} heading={<QuranHero />} front />
      </Section>
    </main>
  );
}
