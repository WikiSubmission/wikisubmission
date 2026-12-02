import { atLeast, COMMUNITY_ID } from "@ws/db";
import { ArrowOutGlyph, ButtonLink, Fact, Facts, Table, TableRow, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { communityChoices } from "../../../../../../lib/dashboard/communities";
import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { shortName } from "../../../../../../lib/names";
import { requireTool } from "../../../../_frame/access";
import { AddOrLink } from "../../../../_frame/add-or-link";
import { RemoveRecord } from "../../../../_frame/remove-record";
import { SheetTitle } from "../../../../_frame/sheet-frame";
import { Group } from "../../../../_frame/tab-page";
import { addOnlineContact, linkOnlineContact, removeOnline } from "../../actions/online";
import { platformLabel } from "../../fields";
import { onlineContactHref, onlineHref, publicOnlineHref } from "../../links";
import { allContacts, onlineCommunity, onlineContactsOf, onlineTags } from "../../reads";
import { CommunityChoice, OnlineFacts } from "./parts";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  return pageMeta({
    kind: "page",
    title: "Online community",
    description:
      "One of the submitters' groups online: where it is, in what language, and how many are in it.",
    path: onlineHref(decodeURIComponent((await params).id)),
    index: false,
  });
}

/**
 * One group online, in the sheet: its facts (the platform chosen with its mark, public or by
 * invite) and its link; the people to ask, shared contacts as a community's, whether public or
 * by invite; the community it belongs to; whether it is published; and, for a developer, the way
 * to remove it.
 */
export default async function OnlineSheet({ params }: Params) {
  const n = decodeURIComponent((await params).id);
  const { tool, viewer } = await requireTool("online", onlineHref(n));
  if (!COMMUNITY_ID.test(n)) notFound();
  const [o, choices, contacts, every, known] = await Promise.all([
    onlineCommunity(n),
    communityChoices(),
    onlineContactsOf(n),
    allContacts(),
    onlineTags(),
  ]);
  if (!o) notFound();
  const linked = new Set(contacts.map((t) => t.id));
  const askPill = (
    <AddOrLink
      label="Add a contact"
      field="Name"
      choices={every
        .filter((t) => !linked.has(t.id))
        .map((t) => ({ value: String(t.id), label: t.name }))}
      add={addOnlineContact.bind(null, o.id)}
      link={linkOnlineContact.bind(null, o.id)}
    />
  );
  return (
    <>
      <SheetTitle title={o.name} caption={platformLabel(o.platform)} />
      <VStack spacing="lg">
        <VStack spacing="md" alignment="leading">
          <OnlineFacts online={o} vouches={atLeast(viewer.role, "admin")} known={known} />
          {/* Its listing where readers find it, once public, as a community's sheet links its page. */}
          {o.published ? (
            <div>
              <ButtonLink
                variant="primary"
                href={publicOnlineHref(o.id)}
                target="_blank"
                rel="noreferrer"
              >
                See public listing
                <ArrowOutGlyph aria-hidden />
              </ButtonLink>
            </div>
          ) : null}
        </VStack>
        <Group id="contacts" title="Ask">
          <VStack spacing="xs" alignment="leading">
            <Table
              label="Contacts"
              columns={[
                { key: "name", header: "Name" },
                { key: "reach", header: "Reach", size: "flex", wide: true },
              ]}
              empty="No one to ask yet"
            >
              {contacts.map((t) => (
                <TableRow
                  key={t.id}
                  href={onlineContactHref(o.id, t.id)}
                  cells={{
                    name: shortName(t.name),
                    reach: [t.phone, t.email, t.instagram, t.discord].filter(Boolean).join(", "),
                  }}
                />
              ))}
            </Table>
            {contacts.length ? askPill : null}
          </VStack>
        </Group>
        <Group id="belongs" title="Belongs to">
          <Facts label="Belongs to">
            <Fact name="Community">
              <CommunityChoice online={o} choices={choices} />
            </Fact>
          </Facts>
        </Group>
        {atLeast(viewer.role, "developer") ? (
          <div>
            <RemoveRecord
              label="Remove group"
              note={`${o.name} will be gone from the list.`}
              remove={removeOnline.bind(null, o.id)}
              back={tool.href}
            />
          </div>
        ) : null}
      </VStack>
    </>
  );
}
