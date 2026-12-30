import { atLeast } from "@ws/db";
import { NOTICE_STATES, noticeState } from "@ws/db/contract";
import { PageSheetFooter } from "@ws/reader";
import { ButtonLink, Fact, Facts, TextLink, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { Fragment } from "react";
import { addressed } from "../../../../../lib/dashboard/codes";
import { pageMeta } from "../../../../../lib/meta/page-meta";
import { requireTool } from "../../../_frame/access";
import { LiveSwitch } from "../../../_frame/live-switch";
import { When } from "../../../_frame/local-time";
import { RemoveRecord } from "../../../_frame/remove-record";
import { SheetTitle } from "../../../_frame/sheet-frame";
import { memberHref } from "../../../organization/members/links";
import { removeNotice, setNoticeShown } from "../actions";
import { APPS, type App, GROUPS, PRIORITIES, takesVersions, toOf, WHERE, whereOf } from "../fields";
import { editNoticeHref, noticeHref } from "../links";
import { NoticePreviews } from "../previews";
import { noticeById } from "../reads";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  return pageMeta({
    kind: "page",
    title: "Alert",
    description:
      "One notice: who sees it and where, whether it is shown and when it holds, and every place it is seen.",
    path: noticeHref({ code: (await params).id }),
    index: false,
  });
}

/**
 * One notice, in the sheet: Shown, the switch that puts it before readers; who it is for (each
 * person chosen by name opening their member card) and where; its priority, whether it may be
 * closed and when it holds; then every place it is seen, on the site and in the apps; and, for an
 * admin, the sheet's foot: Remove alert at its leading end, asked first, and Edit, which opens the
 * composer's steps filled in.
 */
export default async function NoticeSheet({ params }: Params) {
  const asked = (await params).id;
  const { tool, viewer } = await requireTool("notices", noticeHref({ code: asked }));
  const id = await addressed("notices", asked);
  const n = await noticeById(id);
  if (!n) notFound();
  const editable = atLeast(viewer.role, tool.changes ?? tool.minimum);
  const to = toOf(n.audience);
  const where = whereOf(n.audience);
  const ranges = { ios: n.audience.versions, android: n.audience.android_versions };
  return (
    <>
      <SheetTitle title={n.title} caption={NOTICE_STATES[noticeState(n)]} />
      {editable ? (
        <PageSheetFooter>
          <div className="me-auto">
            <RemoveRecord
              label="Remove alert"
              note={`${n.title} will be gone from the site, the apps and this list.`}
              remove={removeNotice.bind(null, n.id)}
              back={tool.href}
            />
          </div>
          <ButtonLink href={editNoticeHref(n)}>Edit</ButtonLink>
        </PageSheetFooter>
      ) : null}
      <VStack spacing="lg">
        <Facts label="Alert">
          <Fact name="Shown">
            <LiveSwitch
              label="Shown"
              value={n.published}
              editable={editable}
              save={setNoticeShown.bind(null, n.id)}
            />
          </Fact>
          <Fact name="For">
            {to === "people"
              ? n.chosen.map((p, i) => (
                  <Fragment key={p.id}>
                    {i ? ", " : null}
                    <TextLink href={memberHref(p.id)}>{p.name}</TextLink>
                  </Fragment>
                ))
              : GROUPS[to].title}
          </Fact>
          <Fact name="Where">{WHERE[where]}</Fact>
          {(Object.keys(APPS) as App[]).map((app) => {
            const { min, max } = ranges[app] ?? {};
            return takesVersions(where, app) && (min || max) ? (
              <Fact key={app} name={`${APPS[app]} versions`}>
                {min && max ? `${min} to ${max}` : min ? `${min} and later` : `${max} and earlier`}
              </Fact>
            ) : null;
          })}
          <Fact name="Priority">
            {PRIORITIES.find((p) => p.value === n.priority)?.label ?? n.priority}
          </Fact>
          <Fact name="Readers may close it">{n.dismissible ? "Yes" : "No"}</Fact>
          <Fact name="Starts">
            <When iso={n.starts_at} />
          </Fact>
          <Fact name="Ends">
            <When iso={n.ends_at} empty="When hidden" />
          </Fact>
          <Fact name="Changed">
            <When iso={n.updated_at} />
          </Fact>
        </Facts>
        <NoticePreviews
          title={n.title}
          body={n.body}
          priority={n.priority}
          action={
            n.action_href && n.action_label ? { label: n.action_label, href: n.action_href } : null
          }
          dismissible={n.dismissible}
          where={where}
        />
      </VStack>
    </>
  );
}
