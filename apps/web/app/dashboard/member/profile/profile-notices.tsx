"use client";

import { NoticeList, onCard, useNotices } from "../../../../components/notices/notices";
import { Group } from "../../_frame/tab-page";

/**
 * The profile's Notices group: what the site has said to this reader that is not a card at the
 * head of the page, those of low priority and those they closed. Nothing when there are none.
 */
export function ProfileNotices() {
  const { notices, closed } = useNotices();
  const rest = notices.filter((n) => !onCard(n, closed));
  if (!rest.length) return null;
  return (
    <Group id="notices" title="Notices">
      <NoticeList notices={rest} />
    </Group>
  );
}
