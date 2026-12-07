"use client";

import { COMMUNITY_ID } from "@ws/db";
import { EditGlyph, FieldDialog, GlyphButton, Input, UI_COPY } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { changeCommunityId } from "../../actions/community";

/**
 * A community's id as a fact: the id, and for a developer the pencil that opens its field. The
 * id is the community's address, so the dialog says what a change does, and a save goes to the
 * sheet at its new address, the old one naming nothing any more.
 */
export function IdFact({ id, canChange }: { id: string; canChange: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState(id);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const next = typed.trim().toLowerCase();
  return (
    <>
      <span className="min-w-0 break-words">{id}</span>
      {canChange ? (
        <>
          <GlyphButton
            aria-label={`${UI_COPY.edit} id`}
            className="records-edit ms-auto"
            onClick={() => {
              setTyped(id);
              setWhy(null);
              setOpen(true);
            }}
          >
            <EditGlyph />
          </GlyphButton>
          <FieldDialog
            open={open}
            onClose={() => setOpen(false)}
            title="ID"
            note={`The community's address is /communities/${next || id}. Links to the old address stop working.`}
            onSave={() =>
              start(async () => {
                const done = await changeCommunityId(id, next).catch(() => ({
                  error: "Not changed.",
                }));
                if ("error" in done) return setWhy(done.error);
                setOpen(false);
                router.replace(done.href);
              })
            }
            canSave={next !== id && COMMUNITY_ID.test(next)}
            busy={pending}
            error={why}
          >
            <Input
              data-autofocus
              aria-label="ID"
              placeholder="melbourne"
              value={typed}
              maxLength={32}
              disabled={pending}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              onChange={(e) => setTyped(e.target.value)}
            />
          </FieldDialog>
        </>
      ) : null}
    </>
  );
}
