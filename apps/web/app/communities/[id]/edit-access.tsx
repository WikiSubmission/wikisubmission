"use client";

import {
  Button,
  ButtonLink,
  CheckSeal,
  EditGlyph,
  FieldDialog,
  GlyphButton,
  GlyphLink,
  TextArea,
  TextButton,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { openSuggestion } from "../../../components/suggestions/suggest-change";
import { EDIT_REQUEST } from "../../../content/access";
import { COMMUNITY_EDIT, COMMUNITY_HELP } from "../../../content/communities";
import { signInHref } from "../../../lib/auth/next";
import { communityScope } from "../../../lib/dashboard/contributions";
import { permissionsHref } from "../../../lib/dashboard/tools";
import { askToEdit } from "../../dashboard/_frame/contribution-actions";
import { communityHref } from "../../dashboard/contributor/communities/links";

/**
 * A community's own action, at the header's trailing end as the app's bar has it: Edit, the
 * pencil, which opens it on the dashboard, for someone who keeps it; Request to manage, which takes an optional
 * note and asks for this community alone, its note offering Suggest a change as the lighter way;
 * Requested, which opens their Permissions, where it can be withdrawn; and for a stranger,
 * Request to manage through signing in, back to this page.
 */
export function CommunityEditAccess({
  id,
  city,
  standing,
  row = false,
}: {
  id: string;
  city: string;
  standing: "edit" | "asked" | "ask" | "signin";
  /**
   * Set in the page's Help section beside Suggest a change, in its style: the small bordered
   * button, saying Request to manage where it asks. The header's request is the pencil alone on the
   * glass, as the app's bar has it, its words its label.
   */
  row?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const look = row ? ({ size: "small" } as const) : ({ variant: "glass" } as const);
  // The header's Edit is the pencil alone, as the app's bar has it; the Help section's says Edit.
  if (standing === "edit")
    return row ? (
      <ButtonLink href={communityHref(id)} {...look}>
        {COMMUNITY_EDIT.edit}
      </ButtonLink>
    ) : (
      <GlyphLink href={communityHref(id)} variant="glass" aria-label={COMMUNITY_EDIT.edit}>
        <EditGlyph />
      </GlyphLink>
    );
  // In the Help section, a request waiting is the same button closed, with the seal; the
  // header's opens Permissions, where it can be withdrawn.
  if (standing === "asked" && row)
    return (
      <Button size="small" disabled>
        <CheckSeal />
        {EDIT_REQUEST.sent}
      </Button>
    );
  if (standing === "asked")
    return (
      <ButtonLink href={permissionsHref} {...look}>
        {EDIT_REQUEST.sent}
      </ButtonLink>
    );
  if (standing === "signin")
    return row ? (
      <ButtonLink href={signInHref(`/communities/${id}`, "manage")} {...look}>
        {COMMUNITY_HELP.manage}
      </ButtonLink>
    ) : (
      <GlyphLink
        href={signInHref(`/communities/${id}`, "manage")}
        variant="glass"
        aria-label={COMMUNITY_HELP.manage}
      >
        <EditGlyph />
      </GlyphLink>
    );
  return (
    <>
      {row ? (
        <Button {...look} onClick={() => setOpen(true)}>
          {COMMUNITY_HELP.manage}
        </Button>
      ) : (
        <GlyphButton
          variant="glass"
          aria-label={COMMUNITY_HELP.manage}
          onClick={() => setOpen(true)}
        >
          <EditGlyph />
        </GlyphButton>
      )}
      <FieldDialog
        open={open}
        onClose={() => setOpen(false)}
        title={COMMUNITY_HELP.manage}
        note={
          <>
            {COMMUNITY_EDIT.note(city)} {COMMUNITY_EDIT.alsoSuggest[0]}{" "}
            <TextButton
              onClick={() => {
                setOpen(false);
                openSuggestion("community", id);
              }}
            >
              {COMMUNITY_EDIT.alsoSuggest[1]}
            </TextButton>{" "}
            {COMMUNITY_EDIT.alsoSuggest[2]}
          </>
        }
        busy={pending}
        error={why}
        saveLabel={EDIT_REQUEST.save}
        onSave={() =>
          start(async () => {
            const failed = await askToEdit("communities", communityScope(id), note).catch(
              () => EDIT_REQUEST.failed,
            );
            setWhy(failed);
            if (!failed) {
              setOpen(false);
              router.refresh();
            }
          })
        }
      >
        <TextArea
          data-autofocus
          aria-label={EDIT_REQUEST.placeholder}
          placeholder={EDIT_REQUEST.placeholder}
          rows={3}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </FieldDialog>
    </>
  );
}
