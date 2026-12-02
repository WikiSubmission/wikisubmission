import { atLeast } from "@ws/db";
import { Avatar, Card, Disclosure, HStack, Pill, Table, TableRow, Text, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { PERMISSIONS } from "../../../../../content/access";
import { supabaseEnv } from "../../../../../lib/auth/env";
import { authClient } from "../../../../../lib/auth/server";
import { avatarSrc } from "../../../../../lib/avatars";
import { communityAreas } from "../../../../../lib/communities";
import { communityChoices } from "../../../../../lib/dashboard/communities";
import { stepWords } from "../../../../../lib/dashboard/contributions";
import { isAccountId, PROFILE_COLUMNS, profileName } from "../../../../../lib/dashboard/profiles";
import { roleLabel } from "../../../../../lib/dashboard/roles";
import { pageMeta } from "../../../../../lib/meta/page-meta";
import { requireTool } from "../../../_frame/access";
import { JoinedWith } from "../../../_frame/joined-with";
import { When } from "../../../_frame/local-time";
import { MemberFacts } from "../../../_frame/member-facts";
import { PermissionPills } from "../../../_frame/permission-pills";
import { SheetTitle } from "../../../_frame/sheet-frame";
import { accessOf } from "../../../member/access/reads";
import { memberHref } from "../links";
import { MemberActivity } from "../member-activity";
import { MemberGrants } from "../member-grants";
import { MemberPresence, MemberSnapshot } from "../member-snapshot";
import { ROLE_HISTORY, roleHistory } from "../reads";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  return pageMeta({
    kind: "page",
    title: "Member",
    description:
      "One WikiSubmission account: who it is, when it joined, the role it holds, and how that role has changed.",
    path: memberHref((await params).id),
    index: false,
  });
}

/**
 * One account, in the sheet over the directory, in the order every part of it is read: for a
 * developer its activity in the identity card (`MemberSnapshot`), then what it may edit beyond
 * its role and the folded account details, each fact editable by those allowed. The other folds say what each
 * holds before it is opened: where it was last seen, its devices, its notifications, its AI
 * usage, its permission history and the changes of its role. The directory only shows; this is
 * where a member is changed.
 */
export default async function MemberSheet({ params }: Params) {
  const { id } = await params;
  const { viewer } = await requireTool("members", memberHref(id));
  // An address that is not an account id is not found, as a number that is not a run's is.
  if (!isAccountId(id)) notFound();
  const db = await authClient();
  const [{ data: m, error }, history, choices, access] = await Promise.all([
    db.from("profiles").select(`${PROFILE_COLUMNS}, religion`).eq("id", id).maybeSingle(),
    roleHistory(id).catch(() => []),
    communityChoices(),
    accessOf(id),
  ]);
  if (error) throw new Error(`member: ${error.message}`);
  if (!m) notFound();
  const name = profileName(m);
  return (
    <>
      <SheetTitle title={name} caption={roleLabel(m.role)} />
      <VStack spacing="lg">
        <Card padding="lg">
          <VStack spacing="lg">
            <HStack alignment="top" spacing="md" className="min-w-0">
              <Avatar name={name} src={avatarSrc(m, supabaseEnv().url)} size="extraLarge" />
              <VStack spacing="sm" className="min-w-0">
                <VStack spacing="xs" className="min-w-0">
                  <Text as="h2" font="heading" className="break-words">
                    {name}
                  </Text>
                  {m.email ? (
                    <Text font="subhead" className="break-words">
                      {m.email}
                    </Text>
                  ) : null}
                </VStack>
                <HStack spacing="sm" wrap>
                  <Pill>{roleLabel(m.role)}</Pill>
                  <Text as="span" font="caption">
                    <JoinedWith since={m.created_at} providers={m.providers} prefix="Joined" />
                  </Text>
                </HStack>
                {m.bio ? (
                  <Text font="subhead" className="line-clamp-2 break-words">
                    {m.bio}
                  </Text>
                ) : null}
              </VStack>
            </HStack>
            {atLeast(viewer.role, "developer") ? <MemberSnapshot id={id} /> : null}
          </VStack>
        </Card>
        <VStack spacing="lg">
          {atLeast(m.role, "contributor") ||
          access.grants.length > 0 ||
          atLeast(viewer.role, "admin") ? (
            <Disclosure heading="h3" headingFont="heading" defaultOpen summary="Permissions">
              <div className="pt-md">
                {/* Permissions beyond the role: what a contributor or a member holds, removed by a
            developer and given by an admin, a member one community. A developer and above hold
            none and edit everything, which their sheet says in the same place. */}
                {atLeast(m.role, "developer") ? (
                  <HStack spacing="xs" wrap>
                    <PermissionPills everything />
                  </HStack>
                ) : null}
                {!atLeast(m.role, "developer") &&
                (atLeast(m.role, "contributor") ||
                  access.grants.length > 0 ||
                  atLeast(viewer.role, "admin")) ? (
                  <MemberGrants
                    profile={m.id}
                    name={name}
                    grants={access.grants}
                    admin={atLeast(viewer.role, "admin")}
                    contributor={atLeast(m.role, "contributor")}
                    areas={await communityAreas()}
                    communities={choices
                      .filter((c) => c.value)
                      .map((c) => ({ id: c.value, title: c.label, area: c.areaTitle }))}
                  />
                ) : null}
              </div>
            </Disclosure>
          ) : null}
          <Disclosure heading="h3" headingFont="heading" defaultOpen summary="Account details">
            <div className="pt-md">
              <MemberFacts member={m} viewer={viewer} communities={choices} />
            </div>
          </Disclosure>
          {atLeast(viewer.role, "developer") ? <MemberPresence id={id} /> : null}
          {atLeast(viewer.role, "developer") ? <MemberActivity id={id} /> : null}
          {access.steps.length ? (
            <Disclosure heading="h3" headingFont="heading" summary={PERMISSIONS.history}>
              <div className="pt-md">
                <Table
                  label={PERMISSIONS.history}
                  columns={[
                    { key: "what", header: "What" },
                    { key: "step", header: "Step", wide: true },
                    { key: "when", header: "When", kind: "mono" },
                  ]}
                >
                  {access.steps.map((s) => (
                    <TableRow
                      key={s.id}
                      cells={{
                        what: s.title,
                        step: s.note
                          ? `${stepWords(s.kind, s.actor)}: ${s.note}`
                          : stepWords(s.kind, s.actor),
                        when: <When iso={s.created_at} />,
                      }}
                    />
                  ))}
                </Table>
              </div>
            </Disclosure>
          ) : null}
          {history.length ? (
            <Disclosure heading="h3" headingFont="heading" summary="Role changes">
              <div className="pt-md">
                <Table
                  label="Role changes"
                  columns={[
                    { key: "change", header: "Change" },
                    { key: "by", header: "By", wide: true },
                    { key: "when", header: "When", kind: "mono" },
                  ]}
                  footer={
                    history.length === ROLE_HISTORY
                      ? `The latest ${ROLE_HISTORY} changes`
                      : undefined
                  }
                >
                  {history.map((c) => (
                    <TableRow
                      key={c.id}
                      cells={{
                        change: `${roleLabel(c.from)} to ${roleLabel(c.to)}`,
                        by: c.by,
                        when: <When iso={c.at} />,
                      }}
                    />
                  ))}
                </Table>
              </div>
            </Disclosure>
          ) : null}
        </VStack>
      </VStack>
    </>
  );
}
