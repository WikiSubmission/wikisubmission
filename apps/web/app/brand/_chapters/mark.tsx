// The first chapter of the brand page: the name, the mission and the mark.
import { site } from "@ws/site";
import { cn, Grid, Text, VStack } from "@ws/ui";
import { Mark } from "../../../components/mark";
import { Chapter, t } from "./parts";

/**
 * The mark as it is kept: its two drawings, each on the page ground of the appearance it was drawn
 * for, then with no ground at all, on this page as it stands.
 */
const VARIANTS = [
  { ground: "light", caption: "On a light ground" },
  { ground: "dark", caption: "On a dark ground" },
  { ground: null, caption: "Transparent" },
] as const;

export function MarkChapter() {
  return (
    <Chapter id="mark" lede={site.mission}>
      <Grid cols={3} spacing="md">
        {VARIANTS.map(({ ground, caption }) => (
          <VStack key={caption} spacing="sm">
            <div
              className={cn(
                "flex aspect-square items-center justify-center rounded-card border p-sheet-margin",
                ground ? "border-hairline-1" : "border-dashed border-hairline-2",
              )}
              style={ground ? { backgroundColor: t.color.page[ground] } : undefined}
            >
              <Mark
                size={200}
                {...(ground ? { on: ground } : {})}
                alt={`WikiSubmission mark, ${caption.toLowerCase()}: a crescent moon holding a tree`}
                className="h-auto max-w-full"
              />
            </div>
            <Text as="span" font="subhead">
              {caption}
            </Text>
          </VStack>
        ))}
      </Grid>
    </Chapter>
  );
}
