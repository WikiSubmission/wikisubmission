import { atLeast, isRole, ROLES, type Role, religionLabel } from "@ws/db";
import type { ReactNode } from "react";
import { NAME_MAX } from "../../../lib/dashboard/profiles";
import { roleLabel } from "../../../lib/dashboard/roles";
import { JoinedWith } from "./joined-with";

/** An account as a sheet reads it. A new piece of metadata is a column read into this shape. */
export interface MemberRecord {
  id: string;
  email: string | null;
  display_name: string;
  avatar_url: string | null;
  /** The picture they chose, in the avatars bucket; shown over the provider's `avatar_url`. */
  avatar_path: string | null;
  /** The editor's settings for a picture made in it (`avatarStyle` reads it). */
  avatar_style: unknown;
  bio: string;
  community_id: string | null;
  /** Their religion by its key, where the sheet reads it; null until they give it. */
  religion?: string | null;
  role: Role;
  created_at: string;
  providers: string[];
}

export const BIO_MAX = 1000;

/**
 * One fact of a person on a sheet (a member's in Members, a leader's on the Organization page).
 * What it is called, what it reads from the record, and, where it may be changed, how: the field
 * the dialog holds, the check the action runs before the database's own, the least role that
 * changes anyone's, and whether the person changes their own. Every fact a sheet shows and edits
 * is an entry here, so a new piece of metadata is one entry, a column, and a key `set_member`
 * allows.
 */
export interface MemberField {
  key: string;
  label: string;
  /** The value as saved; the dialog opens on it. */
  value: (m: MemberRecord) => string;
  /** The value as the row shows it, where that differs: a label, or a line with marks in it. */
  shown?: (m: MemberRecord) => ReactNode;
  edit?: {
    field:
      | {
          kind: "text" | "paragraph";
          maxLength?: number;
          placeholder?: (m: MemberRecord) => string;
        }
      | { kind: "choice"; options: ReadonlyArray<{ value: string; label: string }> };
    /** Refuses a value in the dashboard's words, before the database is asked; null accepts. */
    check: (next: string) => string | null;
    /** The least role that changes anyone's. */
    minimum: Role;
    /** The person changes their own, whatever their role. */
    self?: true;
  };
}

const atMost = (max: number) => (next: string) =>
  next.length > max ? `At most ${max} characters.` : null;

export const MEMBER_FIELDS: readonly MemberField[] = [
  {
    key: "display_name",
    label: "Name",
    value: (m) => m.display_name,
    shown: (m) => m.display_name || m.email?.split("@")[0] || "Member",
    edit: {
      field: {
        kind: "text",
        maxLength: NAME_MAX,
        placeholder: (m) => m.email?.split("@")[0] ?? "",
      },
      check: atMost(NAME_MAX),
      minimum: "admin",
      self: true,
    },
  },
  {
    key: "bio",
    label: "Bio",
    value: (m) => m.bio,
    shown: (m) => m.bio || "Not given",
    edit: {
      field: { kind: "paragraph", maxLength: BIO_MAX },
      check: atMost(BIO_MAX),
      minimum: "admin",
      self: true,
    },
  },
  {
    // Theirs alone to give (`set_religion`), so no one else changes it here.
    key: "religion",
    label: "Religion",
    value: (m) => m.religion ?? "",
    shown: (m) => religionLabel(m.religion) ?? "Not given",
  },
  {
    key: "community_id",
    label: "Community",
    value: (m) => m.community_id ?? "",
    // The choices are the communities, handed in by the sheet; the label is looked up there.
    edit: {
      field: { kind: "choice", options: [] },
      check: () => null,
      minimum: "admin",
      self: true,
    },
  },
  { key: "email", label: "Email", value: (m) => m.email ?? "None on the account" },
  {
    key: "role",
    label: "Role",
    value: (m) => m.role,
    shown: (m) => roleLabel(m.role),
    edit: {
      field: {
        kind: "choice",
        options: [...ROLES].reverse().map((r) => ({ value: r, label: roleLabel(r) })),
      },
      check: (next) => (isRole(next) ? null : "Choose a role."),
      minimum: "admin",
    },
  },
  {
    key: "created_at",
    label: "Joined",
    value: (m) => m.created_at,
    shown: (m) => <JoinedWith since={m.created_at} providers={m.providers} />,
  },
  { key: "id", label: "Account ID", value: (m) => m.id },
];

export const memberField = (key: string) => MEMBER_FIELDS.find((f) => f.key === key);

/**
 * Whether a viewer may change one of a person's fields: as the person themselves, or by rank,
 * which reaches no one ranked above the viewer. `set_member` holds the same.
 */
export const mayEdit = (
  field: MemberField,
  viewer: { id: string; role: Role },
  member: { id: string; role: Role },
): boolean =>
  Boolean(
    field.edit &&
      ((field.edit.self && viewer.id === member.id) ||
        (atLeast(viewer.role, field.edit.minimum) && atLeast(viewer.role, member.role))),
  );
