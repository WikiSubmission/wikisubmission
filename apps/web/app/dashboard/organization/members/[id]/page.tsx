import { atLeast, religionLabel } from "@ws/db";
import {
  Card,
  Grid,
  HistoryGlyph,
  HStack,
  KeyGlyph,
  MemberCard,
  PersonGlyph,
  Text,
  UsageGlyph,
  VStack,
} from "@ws/ui";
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
import { accessOf } from "../../../member/access/reads";
import { memberHref } from "../links";
import { MemberActivity } from "../member-activity";
import { MemberGrants } from "../member-grants";
import { MemberEvent, MemberSection } from "../member-section";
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
        <Group id="member-account" title="Account">
          <Card padding="none" className="divide-y divide-hairline-1">
            <MemberSection
              icon={<PersonGlyph />}
              title="Profile"
              note="Name, bio and account details"
            >
              <MemberFacts member={m} viewer={viewer} communities={choices} />
            </MemberSection>
            {atLeast(m.role, "contributor") ||
            access.grants.length > 0 ||
            atLeast(viewer.role, "admin") ? (
              <MemberSection
                icon={<KeyGlyph />}
                title="Permissions"
                note={
                  atLeast(m.role, "developer")
                    ? "Full access"
                    : access.grants.length
                      ? `${access.grants.length} granted`
                      : "No extra permissions"
                }
              >
                <div>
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
              </MemberSection>
            ) : null}
            {access.steps.length ? (
              <MemberSection icon={<HistoryGlyph />} title={PERMISSIONS.history}>
                <ol className="pt-sm">
                  {access.steps.map((s) => (
                    <MemberEvent key={s.id} title={s.title} at={s.created_at}>
                      {stepWords(s.kind, s.actor)}
                      {s.note ? `. ${s.note}` : null}
                    </MemberEvent>
                  ))}
                </ol>
              </MemberSection>
            ) : null}
            {history.length ? (
              <MemberSection
                icon={<UsageGlyph />}
                title="Role changes"
                note={history[0] ? <When iso={history[0].at} /> : null}
              >
                <ol className="pt-sm">
                  {history.map((c) => (
                    <MemberEvent
                      key={c.id}
                      title={`${roleLabel(c.from)} to ${roleLabel(c.to)}`}
                      at={c.at}
                    >
                      {c.by}
                    </MemberEvent>
                  ))}
                </ol>
                {history.length === ROLE_HISTORY ? (
                  <Text font="caption">The latest {ROLE_HISTORY} changes</Text>
                ) : null}
              </MemberSection>
            ) : null}
          </Card>
        </Group>
      </VStack>
    </>
  );
}
