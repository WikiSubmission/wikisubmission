import {
  Card,
  CardTitle,
  cn,
  EmptyState,
  focusRing,
  Geometry,
  HStack,
  PeopleGlyph,
  Spacer,
  Text,
  VStack,
} from "@ws/ui";
import Link from "next/link";
import { YOUR_COMMUNITY } from "../../content/communities";
import type { YourCommunity } from "../../lib/practices/community";
import { ChooseCommunity } from "../dashboard/contributor/communities/physical/choose-community";

/**
 * A Submitter's community under their city, set as the city's card is, as the app's
 * `YourCommunityCard`: its picture above where it has one, then "Your community" with its city and
 * when it gathers, Change at the trailing end; the picture and the words open its page. Without
 * one, the empty state the communities show, with the way to choose. The chooser is the
 * dashboard's own, which sets the community on the profile.
 */
export function CommunityCard({ yours }: { yours: YourCommunity }) {
  const c = yours.community;
  if (!c)
    return (
      <EmptyState
        action={
          <ChooseCommunity
            viewer={yours.viewer}
            value={yours.chosen}
            label={YOUR_COMMUNITY.choose}
            choices={yours.choices}
            here={yours.here}
          />
        }
      >
        {YOUR_COMMUNITY.empty}
      </EmptyState>
    );
  const href = `/communities/${c.id}`;
  return (
    <Card padding="none" className="group relative isolate overflow-hidden">
      {c.picture ? (
        <div className="relative isolate h-figure-section">
          <Geometry seed={`community-${c.id}`} intensity="fill" plain backdrop={c.picture} />
        </div>
      ) : null}
      <HStack alignment="top" spacing="sm" className="p-md">
        <VStack spacing="xs" className="min-w-0">
          <Text
            as="h2"
            font="caption"
            className="inline-flex items-center gap-xs font-semibold uppercase"
          >
            <PeopleGlyph aria-hidden />
            {YOUR_COMMUNITY.title}
          </Text>
          <CardTitle>
            {/* The link is stretched over the whole card, the picture with it; Change stands above it. */}
            <Link href={href} className={cn("after:absolute after:inset-0", focusRing)}>
              {c.city}
            </Link>
          </CardTitle>
          <Text font="subhead">{c.line}</Text>
        </VStack>
        <Spacer />
        <div className="relative z-raised">
          <ChooseCommunity
            viewer={yours.viewer}
            value={c.id}
            label={YOUR_COMMUNITY.change}
            choices={yours.choices}
            here={yours.here}
          />
        </div>
      </HStack>
    </Card>
  );
}
