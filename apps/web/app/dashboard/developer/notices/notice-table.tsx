import "server-only";

import { describeNoticeAudience, noticeState } from "@ws/db/contract";
import type { ReactNode } from "react";
import { TrailAside } from "../../_frame/tool-panel";
import { toOf, whereOf } from "./fields";
import { NOTICE_PAGE, noticeRows } from "./reads";
import { SortedNotices } from "./sorted-notices";

/**
 * Every notice, newest created first, read once and handed to the table as plain data: it is
 * slotted into the layout, which reads no search params, so the table orders them in place. The
 * state is judged here, at the server's clock, and the audience is worded without where it shows,
 * which the table draws on its own. `add` stands in the empty state before the first, and at the
 * trail's trailing end once there are some, as Announcements does.
 */
export async function NoticeTable({ add }: { add: ReactNode }) {
  const rows = await noticeRows();
  const now = new Date();
  return (
    <>
      {add && rows.length ? <TrailAside>{add}</TrailAside> : null}
      <SortedNotices
        rows={rows.map((n) => ({
          id: n.id,
          code: n.code,
          title: n.title,
          state: noticeState(n, now),
          priority: n.priority,
          where: whereOf(n.audience),
          to:
            toOf(n.audience) === "everyone"
              ? null
              : describeNoticeAudience(
                  { ...n.audience, platforms: [], versions: {}, android_versions: {} },
                  n.chosen.map((p) => p.name),
                ),
          starts: n.starts_at,
        }))}
        footer={rows.length === NOTICE_PAGE ? `The latest ${NOTICE_PAGE}` : null}
        add={add}
      />
    </>
  );
}
