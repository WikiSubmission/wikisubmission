import { ANNOUNCEMENT_FRESH_HOURS, describeAudience } from "@ws/db/contract";
import {
  ButtonLink,
  Grid,
  HStack,
  Pill,
  PlusGlyph,
  Table,
  TableRow,
  TextLink,
  VStack,
} from "@ws/ui";
import { count } from "../../../../../lib/format";
import { When } from "../../../_frame/local-time";
import { TrailAside } from "../../../_frame/tool-panel";
import { memberHref } from "../../../organization/members/links";
import { DeliveryCounts, Line } from "../delivery-status";
import { Inline } from "../inline-list";
import { newAnnouncementHref } from "../links";
import { type AnnouncementRow, announcementRows } from "../reads";
import { WithdrawAnnouncement } from "./announcement-controls";
import { EmailPreview, LockScreenPreview } from "./previews";

/** People as links to their member cards, for a line of names. */
const people = (list: Array<{ id: string; name: string }>) =>
  list.map((p) => ({
    key: p.id,
    node: (
      <TextLink font="subhead" href={memberHref(p.id)}>
        {p.name}
      </TextLink>
    ),
  }));

/**
 * One announcement as it went, beneath its row: the notification where it was pushed and the
 * email where it was emailed, each in its own words, drawn as the composer drew them; whom it was
 * chosen for, whose devices it was planned for and whose inboxes it was written to, each opening
 * their member card; how its deliveries stood; and Withdraw while it can.
 */
function Detail({ a, withdraw }: { a: AnnouncementRow; withdraw: boolean }) {
  const action = (href: string | null, label: string | null) =>
    href ? { label: label ?? "Read more", href } : null;
  const push = { title: a.title, body: a.body, action: action(a.action_href, a.action_label) };
  // The email in its own words; one sent before it had them said the notification's.
  const letter = a.email_subject
    ? {
        subject: a.email_subject,
        heading: a.email_title ?? "",
        body: a.email_body ?? "",
        action: action(a.email_action_href, a.email_action_label),
      }
    : { subject: a.title, heading: "", body: a.body, action: push.action };
  const guests = a.notified.guests;
  return (
    <VStack spacing="md" className="py-xs">
      <Grid cols={2} base={1} spacing="md" alignment="top">
        {a.by_push ? <LockScreenPreview {...push} /> : null}
        {a.by_email ? <EmailPreview {...letter} /> : null}
      </Grid>
      <VStack spacing="xs">
        {a.chosen.length ? (
          <Line name="Chosen">
            <Inline items={people(a.chosen)} />
          </Line>
        ) : null}
        {a.by_push ? (
          <Line name="Notified">
            {a.notified.people.length || guests ? (
              <Inline
                items={[
                  ...people(a.notified.people),
                  ...(guests
                    ? [
                        {
                          key: "guests",
                          node: `${count(guests)} ${guests === 1 ? "guest" : "guests"}`,
                        },
                      ]
                    : []),
                ]}
              />
            ) : (
              "No one yet"
            )}
          </Line>
        ) : null}
        {a.by_email ? (
          <Line name="Emailed">
            {a.emailed.length ? <Inline items={people(a.emailed)} /> : "No one yet"}
          </Line>
        ) : null}
      </VStack>
      {Object.keys(a.counts).length ? <DeliveryCounts counts={a.counts} /> : null}
      {withdraw ? <WithdrawAnnouncement id={a.id} title={a.title} /> : null}
    </VStack>
  );
}

/** + Announcement: the composer, in the sheet over the list. */
function NewAnnouncement() {
  return (
    <ButtonLink variant="primary" href={newAnnouncementHref()}>
      <PlusGlyph aria-hidden />
      Announcement
    </ButtonLink>
  );
}

/**
 * Announcements, newest first: each one's title, who it went to, how many took it, and when,
 * opening to it as it went. An admin writes a new one from the trail's end, or from the empty
 * state before the first, in the sheet that rises over the list, and withdraws one within the
 * hours a late device may still take it. The base of the tool's layout.
 */
export async function AnnouncementList({ editable }: { editable: boolean }) {
  const rows = await announcementRows();
  const fresh = Date.now() - ANNOUNCEMENT_FRESH_HOURS * 3600_000;
  return (
    <VStack spacing="lg">
      {editable && rows.length ? (
        <TrailAside>
          <NewAnnouncement />
        </TrailAside>
      ) : null}
      <Table
        label="Announcements"
        expandable
        columns={[
          { key: "title", header: "Announcement" },
          { key: "to", header: "To", wide: true },
          { key: "sent", header: "Sent", kind: "mono", size: "fit" },
          { key: "when", header: "Published", kind: "mono", size: "fit", wide: true },
        ]}
        empty="No announcements yet. Each one reaches every device that takes them, and inboxes when sent by email."
        emptyAction={editable ? <NewAnnouncement /> : null}
      >
        {rows.map((a) => (
          <TableRow
            key={a.id}
            detail={
              <Detail
                a={a}
                withdraw={editable && !a.withdrawn_at && Date.parse(a.published_at) >= fresh}
              />
            }
            cells={{
              title: (
                <HStack spacing="sm">
                  <span className="min-w-0 truncate">{a.title}</span>
                  {a.withdrawn_at ? (
                    <Pill size="small" tone="quiet">
                      Withdrawn
                    </Pill>
                  ) : null}
                </HStack>
              ),
              to: describeAudience(
                a.audience,
                a.chosen.map((p) => p.name),
              ),
              sent: a.emails
                ? `${count(a.counts.sent ?? 0)} and ${count(a.emails.sent ?? 0)} emails`
                : count(a.counts.sent ?? 0),
              when: <When iso={a.published_at} />,
            }}
          />
        ))}
      </Table>
    </VStack>
  );
}
