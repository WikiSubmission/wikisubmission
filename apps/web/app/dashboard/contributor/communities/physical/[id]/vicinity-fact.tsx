"use client";

import {
  AddGlyph,
  EditGlyph,
  FieldDialog,
  GlyphButton,
  Input,
  Option,
  OptionList,
  Text,
  UI_COPY,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { tried } from "../../../../../../lib/dashboard/refusals";
import { useEditAccess } from "../../../../_frame/edit-access";
import { setCommunityVicinity } from "../../actions/vicinities";
import type { Vicinity } from "../../fields";

/**
 * A community's vicinity as a fact of its own row: its name, or None, with the glyph at the
 * row's trailing end that opens its field, a plus while it has none and the pencil after, as any
 * fact's. The field takes a name; the vicinities in use stand beneath it as a list, one a row, as
 * an address's suggestions do, the one typed marked, and one pressed is the name. A name in use joins that vicinity, a
 * new one makes it, and an emptied field leaves.
 */
export function VicinityFact({
  community,
  vicinity,
  every,
}: {
  community: string;
  /** The vicinity the community names, or none. */
  vicinity: Vicinity | null;
  /** The vicinities in use, offered beneath the field. */
  every: readonly Vicinity[];
}) {
  const editable = useEditAccess();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const was = vicinity?.title ?? "";
  const words = typed.trim().toLowerCase();
  const offered = every.filter((v) => v.title.toLowerCase().includes(words));
  return (
    <>
      {vicinity ? (
        <span className="min-w-0 truncate">{vicinity.title}</span>
      ) : (
        <Text as="span" font="subhead" color="secondary" className="min-w-0 truncate">
          None
        </Text>
      )}
      {editable ? (
        <>
          <GlyphButton
            aria-label={`${vicinity ? UI_COPY.edit : "Add"} vicinity`}
            className="records-edit ms-auto"
            onClick={() => {
              setTyped(was);
              setWhy(null);
              setOpen(true);
            }}
          >
            {vicinity ? <EditGlyph /> : <AddGlyph />}
          </GlyphButton>
          <FieldDialog
            open={open}
            onClose={() => setOpen(false)}
            title="Vicinity"
            note="The wider place it is read with. Leave it empty for none."
            onSave={() =>
              start(async () => {
                const failed = await tried(setCommunityVicinity(community, typed));
                setWhy(failed);
                if (!failed) {
                  setOpen(false);
                  router.refresh();
                }
              })
            }
            canSave={typed.trim() !== was}
            busy={pending}
            error={why}
          >
            <VStack spacing="xs">
              <Input
                data-autofocus
                aria-label="Vicinity"
                placeholder="Greater Toronto"
                value={typed}
                maxLength={60}
                disabled={pending}
                autoComplete="off"
                onChange={(e) => setTyped(e.target.value)}
              />
              {offered.length ? (
                <OptionList aria-label="Vicinities in use">
                  {offered.map((v) => (
                    <Option
                      key={v.id}
                      title={v.title}
                      selected={v.title.toLowerCase() === words}
                      disabled={pending}
                      onClick={() => setTyped(v.title)}
                    />
                  ))}
                </OptionList>
              ) : null}
            </VStack>
          </FieldDialog>
        </>
      ) : null}
    </>
  );
}
