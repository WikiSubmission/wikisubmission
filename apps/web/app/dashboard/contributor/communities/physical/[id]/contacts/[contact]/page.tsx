import { atLeast, COMMUNITY_ID } from "@ws/db";
import { PageSheetFooter } from "@ws/reader";
import { VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { addressed } from "../../../../../../../../lib/dashboard/codes";
import { pageMeta } from "../../../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../../../_frame/access";
import { RemoveRecord } from "../../../../../../_frame/remove-record";
import { SheetTitle } from "../../../../../../_frame/sheet-frame";
import { Group } from "../../../../../../_frame/tab-page";
import { removeContact, unlinkContact } from "../../../../actions/contacts";
import { ContactFacts } from "../../../../contact-facts";
import { communityHref, contactHref } from "../../../../links";
import { community, contact, linkedTo } from "../../../../reads";
import { LinkedTo } from "../../linked-to";

type Params = { params: Promise<{ id: string; contact: string }> };

export async function generateMetadata({ params }: Params) {
  const p = await params;
  return pageMeta({
    kind: "page",
    title: "Contact",
    description: "One person to reach for a community, and the ways to reach them.",
    path: contactHref(decodeURIComponent(p.id), { code: p.contact }),
    index: false,
  });
}

/**
 * One contact, a page within the community's sheet, with back to the community: their ways to
 * be reached; the communities they answer for; and at the foot, for a developer, Remove, which
 * takes them off every community, and Unlink, which takes them off this one. The public page shows them wherever a community they answer for is published.
 */
export default async function ContactPage({ params }: Params) {
  const p = await params;
  const id = decodeURIComponent(p.id);
  const { viewer } = await requireTool("physical", contactHref(id, { code: p.contact }));
  if (!COMMUNITY_ID.test(id)) notFound();
  const n = await addressed("contacts", p.contact);
  const [c, t, linked] = await Promise.all([
    community(id),
    contact(n),
    linkedTo("community_contacts", n),
  ]);
  if (!c || !t || !linked.some((l) => l.id === id)) notFound();
  return (
    <>
      <SheetTitle
        title={t.name}
        caption={c.name}
        back={{ label: c.name, href: communityHref(c.id) }}
      />
      <PageSheetFooter>
        {atLeast(viewer.role, "developer") ? (
          <div className="me-auto">
            <RemoveRecord
              label="Remove contact"
              note={`${t.name} will be gone from every community.`}
              remove={removeContact.bind(null, t.id)}
              back={communityHref(c.id)}
            />
          </div>
        ) : null}
        <RemoveRecord
          label="Unlink"
          confirm="Unlink"
          note={`${t.name} will no longer be listed for ${c.name}; they stay for any other community.`}
          remove={unlinkContact.bind(null, c.id, t.id)}
          back={communityHref(c.id)}
        />
      </PageSheetFooter>
      <VStack spacing="lg">
        <ContactFacts contact={t} country={c.country} />
        <Group id="communities" title="Communities">
          <LinkedTo communities={linked} />
        </Group>
      </VStack>
    </>
  );
}
