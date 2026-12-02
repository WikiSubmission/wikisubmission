import type { Role } from "@ws/db";
import { Fact, Facts } from "@ws/ui";
import type { ReactNode } from "react";
import { roleLabel } from "../../../lib/dashboard/roles";
import { When } from "./local-time";

export interface Profile {
  id: string;
  name: string;
  email: string | null;
  role: Role;
  since: string | null;
  /** How they sign in: "Apple", "Google". Known only for the viewer's own account. */
  providers?: string[];
  lastSignIn?: string | null;
}

// Email is no way in on the site; it names the local test account that docs/Features/accounts.md
// makes through the Auth admin API and opens with a generated link.
const PROVIDER: Record<string, string> = { apple: "Apple", google: "Google", email: "Email link" };

/**
 * An account's facts: what it is called, how to reach it, its role, when it began, and, for your
 * own, how you sign in and when you last did. The account sheet and a member's sheet show the
 * same facts, so one added here reaches both; your own account hands in `name`, the field that
 * changes it, in the name's place.
 */
export function ProfileTable({ profile, name }: { profile: Profile; name?: ReactNode }) {
  const rows: Array<[string, ReactNode]> = [
    ["Name", name ?? profile.name],
    ["Email", profile.email ?? "None on the account"],
    ["Role", roleLabel(profile.role)],
    ["Joined", <When key="joined" iso={profile.since} date empty="Unknown" />],
  ];
  if (profile.providers?.length)
    rows.push(["Signs in with", profile.providers.map((p) => PROVIDER[p] ?? p).join(", ")]);
  if (profile.lastSignIn !== undefined)
    rows.push(["Last signed in", <When key="last" iso={profile.lastSignIn} />]);
  rows.push(["Account ID", profile.id]);
  return (
    <Facts label="Profile">
      {rows.map(([what, value]) => (
        <Fact key={what} name={what}>
          {value}
        </Fact>
      ))}
    </Facts>
  );
}
