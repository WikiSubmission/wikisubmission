import { atLeast, COMMUNITY_ID, isUuid } from "@ws/db";
import { PageSheetFooter } from "@ws/reader";
import { notFound } from "next/navigation";
import { pageMeta } from "../../../../../../../../lib/meta/page-meta";
import { shortName } from "../../../../../../../../lib/names";
import { requireTool } from "../../../../../../_frame/access";
import { RemoveRecord } from "../../../../../../_frame/remove-record";
import { SheetTitle } from "../../../../../../_frame/sheet-frame";
import { removeContact } from "../../../../actions/contacts";
import { unlinkOnlineContact } from "../../../../actions/online";
import { ContactFacts } from "../../../../contact-facts";
import { onlineContactHref, onlineHref } from "../../../../links";
import { community, contact, onlineCommunity, onlineContactsOf } from "../../../../reads";

type Params = { params: Promise<{ id: string; contact: string }> };

export async function generateMetadata({ params }: Params) {
  const p = await params;
  return pageMeta({
    kind: "page",
    title: "Contact",
    description: "One person to ask for a group by invite, and the ways to reach them.",
    path: onlineContactHref(decodeURIComponent(p.id), decodeURIComponent(p.contact)),
    index: false,
  });
}

/** One of a group's contacts, a page within the group's sheet, with back to the group. */
export default async function OnlineContactPage({ params }: Params) {
  const p = await params;
  const id = decodeURIComponent(p.id);
  const n = decodeURIComponent(p.contact);
  const { viewer } = await requireTool("online", onlineContactHref(id, n));
  if (!COMMUNITY_ID.test(id) || !isUuid(n)) notFound();
  const [o, t, linked] = await Promise.all([onlineCommunity(id), contact(n), onlineContactsOf(id)]);
  if (!o || !t || !linked.some((x) => x.id === n)) notFound();
  // A group's community, where it has one, gives a phone number its country code.
  const home = o.community_id ? await community(o.community_id) : null;
  return (
    <>
      <SheetTitle
        title={shortName(t.name)}
        caption={o.name}
        back={{ label: o.name, href: onlineHref(o.id) }}
      />
      <PageSheetFooter>
        {atLeast(viewer.role, "developer") ? (
          <div className="me-auto">
            <RemoveRecord
              label="Remove contact"
              note={`${shortName(t.name)} will be gone from everywhere.`}
              remove={removeContact.bind(null, t.id)}
              back={onlineHref(o.id)}
            />
          </div>
        ) : null}
        <RemoveRecord
          label="Unlink"
          confirm="Unlink"
          note={`${shortName(t.name)} will no longer be asked for ${o.name}; they stay wherever else they are listed.`}
          remove={unlinkOnlineContact.bind(null, o.id, t.id)}
          back={onlineHref(o.id)}
        />
      </PageSheetFooter>
      <ContactFacts contact={t} country={home?.country} />
    </>
  );
}
