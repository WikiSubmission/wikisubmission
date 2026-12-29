import { atLeast, religionLabel } from "@ws/db";
import { Grid, HStack, MemberCard, Table, TableRow, Text, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { PERMISSIONS } from "../../../../../content/access";
import { supabaseEnv } from "../../../../../lib/auth/env";
import { authClient } from "../../../../../lib/auth/server";
import { avatarSrc } from "../../../../../lib/avatars";
import { communityAreas } from "../../../../../lib/communities";
import { namedChoice } from "../../../../../lib/communities/choices";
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
import { Group } from "../../../_frame/tab-page";
import { accessOf } from "../../../member/profile/access-reads";
import { memberHref } from "../links";
import { MemberActivity } from "../member-activity";
import { MemberGrants } from "../member-grants";
import { MemberApps, MemberPresence, MemberSnapshot } from "../member-snapshot";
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
  const home = m.community_id
    ? await db.from("communities").select("image_url").eq("id", m.community_id).maybeSingle()
    : null;
  return (
    <>
      {/* The card names the person and their role, so the bar carries the name alone. */}
      <SheetTitle title={name} />
      <VStack width="wide" spacing="lg" className="@container mx-auto w-full min-w-0">
        <MemberCard
          seed={m.id}
          name={name}
          avatar={avatarSrc(m, supabaseEnv().url)}
          email={m.email}
          backdrop={home?.data?.image_url}
          roleLabel={roleLabel(m.role)}
          details={
            <Grid
              contained
              base={2}
              cols={2}
              lg={4}
              spacing="md"
              className="border-t border-hairline-1 pt-md"
            >
              <VStack spacing="xs">
                <Text font="caption" color="secondary">
                  Religion
                </Text>
                <Text font="label">{religionLabel(m.religion) ?? "Not given"}</Text>
              </VStack>
              <VStack spacing="xs">
                <Text font="caption" color="secondary">
                  Community
                </Text>
                <Text font="label" className="break-words">
                  {m.community_id ? namedChoice(choices, m.community_id) : "None selected"}
                </Text>
              </VStack>
              {atLeast(viewer.role, "developer") ? <MemberApps id={id} /> : null}
            </Grid>
          }
          since={<JoinedWith since={m.created_at} providers={m.providers} prefix="Since" />}
        />
        {atLeast(viewer.role, "developer") ? (
          <Group id="member-activity" title="Activity">
            <Grid contained cols={2} lg={4} base={1} className="has-open:items-start">
              <MemberSnapshot id={id} />
              <MemberActivity id={id} />
              <MemberPresence id={id} />
            </Grid>
          </Group>
        ) : null}
        <Group id="member-account" title="Profile">
          <MemberFacts member={m} viewer={viewer} communities={choices} />
        </Group>
        {atLeast(m.role, "contributor") ||
        access.grants.length > 0 ||
        atLeast(viewer.role, "admin") ? (
          <Group
            id="member-permissions"
            title="Permissions"
            subtitle={access.grants.length ? `${access.grants.length} granted` : null}
          >
            {atLeast(m.role, "developer") ? (
              <HStack spacing="xs" wrap>
                <PermissionPills everything />
              </HStack>
            ) : (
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
            )}
          </Group>
        ) : null}
        {access.steps.length ? (
          <Group id="permission-history" title={PERMISSIONS.history} defaultOpen={false}>
            {/* As the member's own Profile lists it. */}
            <Table
              label={PERMISSIONS.history}
              columns={[
                { key: "what", header: "What", name: true },
                { key: "step", header: "Step", wrap: true },
                { key: "when", header: "When", kind: "mono" },
              ]}
            >
              {access.steps.map((s) => (
                <TableRow
                  key={s.id}
                  cells={{
                    what: s.title,
                    step: s.note
                      ? `${stepWords(s.kind, s.actor)}. ${s.note}`
                      : stepWords(s.kind, s.actor),
                    when: <When iso={s.created_at} />,
                  }}
                />
              ))}
            </Table>
          </Group>
        ) : null}
        {history.length ? (
          <Group
            id="role-changes"
            defaultOpen={false}
            title="Role changes"
            subtitle={history[0] ? <When iso={history[0].at} /> : null}
          >
            <Table
              label="Role changes"
              columns={[
                { key: "change", header: "Change", name: true },
                { key: "by", header: "By", wrap: true },
                { key: "when", header: "When", kind: "mono" },
              ]}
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
            {history.length === ROLE_HISTORY ? (
              <Text font="caption">The latest {ROLE_HISTORY} changes</Text>
            ) : null}
          </Group>
        ) : null}
      </VStack>
    </>
  );
}
