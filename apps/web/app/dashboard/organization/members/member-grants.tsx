"use client";

import {
  Button,
  Checkbox,
  EmptyState,
  FieldDialog,
  HStack,
  Select,
  Text,
  TextArea,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Failure } from "../../../../components/failure";
import { NOTE_PLACEHOLDER, PERMISSIONS } from "../../../../content/access";
import { NOT_SAVED } from "../../../../content/errors";
import type { Area } from "../../../../lib/communities/areas";
import { CONCERNS, type Concern, scopesOf } from "../../../../lib/dashboard/contributions";
import { grantEdit, revokeEdit } from "../../_frame/contribution-actions";

/** A grant as the member's page lists it, named by the database (`contribution_access`). */
export interface HeldGrant {
  concern: string;
  scope: string;
  title: string;
  granted_by: string | null;
}

/**
 * What someone may edit beyond their role, on their sheet as its other facts stand: each grant a
 * row by what it covers, who gave it beneath, and Remove at its end, which asks for a note
 * to them, for a developer and above, or the empty cutout where there are none; then, for an
 * admin, Give permission, which opens a small card: on a
 * contributor's sheet the concern and an area or language, on a member's one community to manage,
 * the scope approving their request would give, without their having to ask.
 */
export function MemberGrants({
  profile,
  name,
  grants,
  admin,
  contributor,
  areas,
  communities,
}: {
  profile: string;
  /** The person's name, for the note Remove sends them. */
  name: string;
  grants: HeldGrant[];
  admin: boolean;
  /** Whether the person is a contributor, who reads everything and may be granted anything. */
  contributor: boolean;
  /** The areas of the world, the scopes of the communities. */
  areas: readonly Area[];
  /** The communities a member may be given to manage, each with the area it is in. */
  communities: ReadonlyArray<{ id: string; title: string; area: string }>;
}) {
  const router = useRouter();
  const [concern, setConcern] = useState<Concern>("library");
  const [scope, setScope] = useState("");
  const [community, setCommunity] = useState("");
  const [taking, setTaking] = useState<HeldGrant | null>(null);
  const [granting, setGranting] = useState(false);
  const [note, setNote] = useState("");
  const [notify, setNotify] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (act: () => Promise<string | null>) =>
    start(async () => {
      const failed = await act().catch(() => NOT_SAVED);
      setWhy(failed);
      if (!failed) {
        setTaking(null);
        setGranting(false);
        setNote("");
        setNotify(false);
        router.refresh();
      }
    });
  const scopes = scopesOf(concern, areas);
  const give = admin ? (
    <Button
      disabled={pending}
      onClick={() => {
        setNotify(false);
        setGranting(true);
      }}
    >
      {PERMISSIONS.give}
    </Button>
  ) : undefined;
  return (
    <VStack spacing="sm">
      {grants.length ? (
        <>
          <VStack spacing="md">
            {grants.map((g) => (
              <HStack wrap key={`${g.concern}:${g.scope}`} className="justify-between">
                <VStack spacing="xs">
                  <Text font="label">{g.title}</Text>
                  {g.granted_by ? <Text font="caption">Given by {g.granted_by}</Text> : null}
                </VStack>
                <Button
                  size="small"
                  destructive
                  disabled={pending}
                  onClick={() => {
                    setNotify(false);
                    setNote("");
                    setTaking(g);
                  }}
                >
                  {PERMISSIONS.remove}
                </Button>
              </HStack>
            ))}
          </VStack>
          {give ? <HStack>{give}</HStack> : null}
        </>
      ) : (
        <EmptyState action={give}>{PERMISSIONS.none}</EmptyState>
      )}
      {why && taking === null && !granting ? <Failure why={why} /> : null}
      <FieldDialog
        open={taking !== null}
        onClose={() => setTaking(null)}
        title="Remove permission"
        note={taking ? `${name} will no longer edit ${taking.title}.` : ""}
        destructive
        busy={pending}
        error={why}
        saveLabel={PERMISSIONS.remove}
        onSave={() =>
          taking && run(() => revokeEdit(profile, taking.concern, taking.scope, note, notify))
        }
      >
        <TextArea
          data-autofocus
          aria-label={NOTE_PLACEHOLDER}
          placeholder={NOTE_PLACEHOLDER}
          rows={3}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        {/* The note is kept in permission history either way; told, they read it too. */}
        <Checkbox checked={notify} onChange={setNotify}>
          Tell {name}, with the note
        </Checkbox>
      </FieldDialog>
      <FieldDialog
        open={granting}
        onClose={() => setGranting(false)}
        title={PERMISSIONS.give}
        note={contributor ? undefined : `${name} will edit this community alone, as its manager.`}
        busy={pending}
        error={why}
        canSave={contributor || community !== ""}
        saveLabel="Give"
        onSave={() =>
          run(() =>
            contributor
              ? grantEdit(profile, concern, scope, notify)
              : community
                ? grantEdit(profile, "communities", `community:${community}`, notify)
                : Promise.resolve("Choose a community first."),
          )
        }
      >
        {contributor ? null : (
          <Select
            aria-label="Community"
            value={community}
            onChange={(e) => setCommunity(e.target.value)}
          >
            <option value="">Choose a community</option>
            {[...new Set(communities.map((c) => c.area))].map((area) => (
              <optgroup key={area} label={area || "Elsewhere"}>
                {communities
                  .filter((c) => c.area === area)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
              </optgroup>
            ))}
          </Select>
        )}
        {contributor ? (
          <>
            <Select
              aria-label="What to edit"
              value={concern}
              onChange={(e) => {
                setConcern(e.target.value as Concern);
                setScope("");
              }}
            >
              {(Object.keys(CONCERNS) as Concern[]).map((c) => (
                <option key={c} value={c}>
                  {CONCERNS[c].title}
                </option>
              ))}
            </Select>
            {scopes.length ? (
              <Select
                aria-label="Area or language"
                value={scope}
                onChange={(e) => setScope(e.target.value)}
              >
                <option value="">
                  {CONCERNS[concern].scopes === "languages" ? "All languages" : "All areas"}
                </option>
                {scopes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </Select>
            ) : null}
          </>
        ) : null}
        <Checkbox checked={notify} onChange={setNotify}>
          Tell {name}
        </Checkbox>
      </FieldDialog>
    </VStack>
  );
}
