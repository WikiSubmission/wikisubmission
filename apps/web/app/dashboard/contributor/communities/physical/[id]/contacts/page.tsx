import { COMMUNITY_ID } from "@ws/db";
import { notFound } from "next/navigation";
import { pageMeta } from "../../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../../_frame/access";
import { SheetTitle } from "../../../../../_frame/sheet-frame";
import { communityHref, contactsHref } from "../../../links";
import { allContacts, community, contactsOf } from "../../../reads";
import { ContactList } from "../lists";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  const id = decodeURIComponent((await params).id);
  return pageMeta({
    kind: "page",
    title: "Contacts",
    description:
      "The people to reach for a community, and the ways a newcomer can get in touch with them.",
    path: contactsHref(id),
    index: false,
  });
}

/**
 * A community's contacts on their own, a page within its sheet with back to the community: the
 * list the peek on Physical opens, where they are added, linked, and opened to change or take off.
 */
export default async function ContactsPage({ params }: Params) {
  const id = decodeURIComponent((await params).id);
  await requireTool("physical", contactsHref(id));
  if (!COMMUNITY_ID.test(id)) notFound();
  const [c, contacts, every] = await Promise.all([community(id), contactsOf(id), allContacts()]);
  if (!c) notFound();
  return (
    <>
      <SheetTitle
        title="Contacts"
        caption={c.name}
        back={{ label: c.name, href: communityHref(c.id) }}
      />
      <ContactList community={c.id} contacts={contacts} every={every} />
    </>
  );
}
