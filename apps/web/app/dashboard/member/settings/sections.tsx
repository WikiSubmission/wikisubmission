import { atLeast, type Role } from "@ws/db";
import type { PracticePlace } from "@ws/db/contract";
import { Fact, VStack } from "@ws/ui";
import type { ReactNode } from "react";
import type { Viewer } from "../../../../lib/auth/server";
import type { CommunityChoice } from "../../../../lib/dashboard/communities";
import type { MemberRecord } from "../../_frame/member-fields";
import { type Profile, ProfileTable } from "../../_frame/profile-table";
import { Group } from "../../_frame/tab-page";
import type { Device } from "../notifications/notifications";
import { AccountEnd } from "./account-end";
import { Bio } from "./bio";
import { Chats } from "./chats";
import { CommunityFact } from "./community-fact";
import { NameFact } from "./name-field";
import { Passkeys } from "./passkeys";
import { Religion } from "./religion";

/** What a section is handed: who is signed in, and what the sign-in provider knows of them. */
export interface AccountContext {
  viewer: Viewer;
  profile: Profile;
  /** The viewer's settings as rows; a setting with no row is at its default. */
  preferences: ReadonlyArray<{ key: string; value: unknown }>;
  /** Their profile as the member sheets read it, for the few words the team page shows. */
  member: MemberRecord;
  /** The name as saved, which may be empty; `profile.name` is what the site then calls them. */
  displayName: string;
  /** Their religion by its key, or null until they give it. */
  religion: string | null;
  /** The community they belong to, if any, and the communities to choose from. */
  communityId: string;
  communities: ReadonlyArray<CommunityChoice>;
  /** The phones and browsers that take their notifications. */
  devices: ReadonlyArray<Device>;
  /** The city their practices, and so their reminders, are read for. */
  city: PracticePlace | null;
}

/**
 * A part of the Account tab: its heading, the least role that sees it, and what it holds.
 * The tab draws every section the viewer's role opens, in this order. A new part of the
 * account (preferences, notifications, bookmarks, a display name the member can change) is an
 * entry here with a component of its own; nothing else in the tab changes.
 */
export interface AccountSection {
  id: string;
  title: string;
  minimum: Role;
  Body: (context: AccountContext) => ReactNode;
}

export const ACCOUNT_SECTIONS: AccountSection[] = [
  {
    id: "profile",
    title: "Profile",
    minimum: "member",
    // Someone on the team (above member) also keeps the few words their card shows.
    Body: ({ profile, displayName, member, viewer }) => (
      <VStack spacing="md">
        <ProfileTable
          profile={profile}
          name={<NameFact name={displayName} shown={profile.name} />}
        />
        {atLeast(viewer.role, "contributor") ? <Bio id={profile.id} value={member.bio} /> : null}
      </VStack>
    ),
  },
  {
    id: "passkeys",
    title: "Passkeys",
    minimum: "member",
    Body: () => <Passkeys />,
  },
  { id: "chats", title: "Chats", minimum: "member", Body: () => <Chats /> },
  { id: "account", title: "Account", minimum: "member", Body: () => <AccountEnd /> },
];

/**
 * The parts of the account that say who you are among the communities, on the Profile overview
 * after your card rather than in the Account tab: your religion, with a Submitter's
 * physical community.
 */
export const PROFILE_SECTIONS: AccountSection[] = [
  {
    id: "religion",
    title: "Your religion",
    minimum: "member",
    // A Submitter's physical community is the next row.
    Body: ({ religion, profile, communityId, communities }) => (
      <Religion
        value={religion}
        community={communities.find((c) => c.value === communityId && c.value)?.label ?? null}
      >
        {religion === "submitter" ? (
          <Fact name="Physical community">
            <CommunityFact id={profile.id} value={communityId} choices={communities} />
          </Fact>
        ) : null}
      </Religion>
    ),
  },
];

/** Each section of a list the viewer's role opens, under its heading. */
export function Sections({
  list,
  context,
}: {
  list: readonly AccountSection[];
  context: AccountContext;
}) {
  return list
    .filter((s) => atLeast(context.viewer.role, s.minimum))
    .map(({ id, title, Body }) => (
      <Group key={id} id={id} title={title}>
        <Body {...context} />
      </Group>
    ));
}
