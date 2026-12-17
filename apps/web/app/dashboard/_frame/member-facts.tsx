"use client";

import { atLeast, isRole, type Role } from "@ws/db";
import { Grid, HStack, Text, VStack } from "@ws/ui";
import { communityOptions, namedChoice } from "../../../lib/communities/choices";
import type { CommunityChoice } from "../../../lib/dashboard/communities";
import { EditableFact } from "./editable-fact";
import { setMember } from "./member-actions";
import { MEMBER_FIELDS, type MemberRecord, mayEdit } from "./member-fields";

/**
 * A person's facts from the registry, each the viewer may change with its edit glyph and dialog:
 * their own name, title and bio, and, by rank, those of anyone not above them. The rest show their
 * values alone. `only` narrows the sheet to some of the facts, in the registry's order. The role
 * offers no rung above the viewer's own, which the database would refuse (`guard_role_rank`).
 */
export function MemberFacts({
  member,
  viewer,
  only,
  communities = [],
}: {
  member: MemberRecord;
  viewer: { id: string; role: Role };
  only?: readonly string[];
  /** The communities a person may belong to; the community field lists them as every chooser does. */
  communities?: ReadonlyArray<CommunityChoice>;
}) {
  const fields = MEMBER_FIELDS.filter(
    (f) =>
      (!only || only.includes(f.key)) &&
      (f.key !== "community_id" || member.religion === "submitter"),
  );
  const label = (key: string, value: string) =>
    key === "community_id" ? namedChoice(communities, value) : undefined;
  return (
    <div>
      <Grid contained cols={2} base={1} spacing="xs" className="-mx-sm">
        {fields.map((f) => (
          <VStack
            key={f.key}
            padding="sm"
            spacing="xs"
            className={`records-fact relative min-w-0 rounded-control ${["bio", "email", "id"].includes(f.key) ? "col-span-full" : ""}`}
          >
            <Text font="caption" color="secondary">
              {f.label}
            </Text>
            <HStack className="break-words">
              {f.edit ? (
                <EditableFact
                  label={f.label}
                  value={f.value(member)}
                  shown={
                    label(f.key, f.value(member)) ?? (f.shown ? String(f.shown(member)) : undefined)
                  }
                  editable={mayEdit(f, viewer, member)}
                  field={
                    f.key === "community_id"
                      ? { kind: "choice", options: communityOptions(communities) }
                      : f.edit.field.kind === "choice"
                        ? {
                            ...f.edit.field,
                            options:
                              f.key === "role"
                                ? f.edit.field.options.filter(
                                    (o) => isRole(o.value) && atLeast(viewer.role, o.value),
                                  )
                                : f.edit.field.options,
                          }
                        : {
                            kind: f.edit.field.kind,
                            maxLength: f.edit.field.maxLength,
                            placeholder: f.edit.field.placeholder?.(member),
                          }
                  }
                  save={(next) => setMember(member.id, f.key, next)}
                />
              ) : (
                (f.shown ?? f.value)(member)
              )}
            </HStack>
          </VStack>
        ))}
      </Grid>
    </div>
  );
}
