import { site } from "@ws/site";
import { Text, TextLink } from "@ws/ui";
import {
  COMMUNITIES_NOTICE,
  COMMUNITIES_NOTICE_VERSE,
  COMMUNITIES_WRITE,
} from "../../content/communities";
import { plainState, verseHref } from "../../lib/reader/href";

/**
 * The footnote every communities page closes on, under a hairline: who stands behind a listing,
 * the verse to read it by, the standard every listing is held to, and the way to write to us. A
 * directory speaks of every listing; a listing's own page of itself, and with its disclaimer off
 * says only the standard and the way to write to us.
 */
export function CommunitiesNotice({
  of = "directory",
  disclaimer = true,
}: {
  of?: keyof typeof COMMUNITIES_NOTICE;
  disclaimer?: boolean;
}) {
  const { chapter, verse } = COMMUNITIES_NOTICE_VERSE;
  const { listed, standard, write, after } = COMMUNITIES_WRITE;
  return (
    <Text
      font="caption"
      color="secondary"
      width="reading"
      className="border-t border-hairline-1 pt-md"
    >
      {disclaimer ? (
        <>
          {COMMUNITIES_NOTICE[of]} (
          <TextLink href={verseHref(plainState, chapter, verse)} font="caption">
            {chapter}:{verse}
          </TextLink>
          ).{" "}
        </>
      ) : null}
      {listed}{" "}
      <TextLink href={site.listings} font="caption">
        {standard}
      </TextLink>
      .{" "}
      <TextLink href={`mailto:${site.contact}`} font="caption">
        {write}
      </TextLink>{" "}
      {after}
    </Text>
  );
}
