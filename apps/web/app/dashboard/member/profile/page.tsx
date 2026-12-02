import { MASTER_PREFERENCE } from "@ws/db/contract";
import { MemberCard, VStack } from "@ws/ui";
import { AllowanceSummary } from "../../../../components/ai-allowance";
import { NoticeCards } from "../../../../components/notices/notices";
import { authClient } from "../../../../lib/auth/server";
import { avatarStyle } from "../../../../lib/avatars";
import { roleLabel } from "../../../../lib/dashboard/roles";
import { toolById } from "../../../../lib/dashboard/tools";
import { requireTool, toolMeta } from "../../_frame/access";
import { JoinedWith } from "../../_frame/joined-with";
import { Group } from "../../_frame/tab-page";
import { accountContext } from "../settings/context";
import type { AccountContext } from "../settings/sections";
import { PROFILE_SECTIONS, Sections } from "../settings/sections";
import { myAllowance } from "./allowance-reads";
import { AvatarEditor } from "./avatar-editor";
import { PermissionsSummary } from "./permissions-summary";
import { PracticesSummary } from "./practices-summary";
import { ProfileNotices } from "./profile-notices";

export const metadata = toolMeta("profile-overview");

/** Where the account's notifications stand, in a line, and whether they are on at all. */
function notificationsSummary({ devices, preferences }: AccountContext) {
  const on = devices.filter((d) => !d.disabled_at && d.enabled).length;
  if (!on) return { summary: "Not on for any device yet.", on: false };
  if (preferences.find((p) => p.key === MASTER_PREFERENCE)?.value === false)
    return { summary: "Paused.", on: false };
  return { summary: on === 1 ? "On for one device." : `On for ${on} devices.`, on: true };
}

/**
 * Everyone's door, the section's own tool: the notices standing as cards, then the viewer's card,
 * which opens the account, on their community's picture where it has one, with the way to change
 * their picture beneath it; then their religion
 * (PROFILE_SECTIONS), their practices at a glance for the city they keep, their permissions
 * (the role and what they may edit, `PermissionsSummary`), their SubmissionAI allowance, and the rest of what the site has said to them under Notices.
 */
export default async function ProfileOverview() {
  const { viewer } = await requireTool("profile-overview");
  const db = await authClient();
  const [home, context] = await Promise.all([
    viewer.community
      ? db.from("communities").select("image_url").eq("id", viewer.community).maybeSingle()
      : null,
    accountContext(viewer),
  ]);
  return (
    <VStack width="reading" spacing="lg">
      <NoticeCards />
      <MemberCard
        href={toolById("settings").href}
        seed={viewer.id}
        name={viewer.name}
        avatar={viewer.avatar}
        email={viewer.email}
        backdrop={home?.data?.image_url}
        roleLabel={roleLabel(viewer.role)}
        since={<JoinedWith since={viewer.since} providers={viewer.providers} prefix="Since" />}
        aria-label={`Account, ${viewer.name}`}
        avatarAction={
          <AvatarEditor
            userId={viewer.id}
            name={viewer.name}
            shown={viewer.avatar}
            chosen={Boolean(context.member.avatar_path)}
            style={avatarStyle(context.member.avatar_style)}
            provided={Boolean(context.member.avatar_url)}
          />
        }
      />
      <Sections list={PROFILE_SECTIONS} context={context} />
      <Group id="practices" title="Practices">
        <PracticesSummary
          initial={context.city}
          notifications={{
            href: toolById("my-notifications").href,
            ...notificationsSummary(context),
          }}
        />
      </Group>
      <PermissionsSummary viewer={viewer} />
      <Group id="ai-allowance" title="SubmissionAI">
        <AllowanceSummary initial={await myAllowance()} />
      </Group>
      <ProfileNotices />
    </VStack>
  );
}
