import { HStack } from "@ws/ui";
import { BookmarksBarButton } from "../../../components/bookmarks/bookmark-toggle";
import { HistoryBarButton } from "../../../components/history/history-button";
import { SectionBar } from "../../../components/section-bar";
import { homedGroup } from "../../../lib/site-groups";

const scripture = homedGroup("scripture");

export function ScriptureBar({ selected }: { selected: string }) {
  return (
    <SectionBar
      group={scripture}
      selected={selected}
      trailing={
        <HStack spacing="xs">
          <HistoryBarButton />
          <BookmarksBarButton />
        </HStack>
      }
    />
  );
}
