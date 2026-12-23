import { site } from "@ws/site";
import { ButtonLink, ChevronGlyph, HStack } from "@ws/ui";
import { SharePage } from "../../components/share-page";

/** Over an artist's or a genre's title, as the app's bar has them: back to Music, and Share. */
export function PageEnds({ path, title }: { path: string; title: string }) {
  return (
    <HStack spacing="sm" className="w-full justify-between">
      <ButtonLink href={site.music} variant="glass">
        <ChevronGlyph direction="back" aria-hidden />
        Music
      </ButtonLink>
      <SharePage path={path} title={title} variant="glass" />
    </HStack>
  );
}
