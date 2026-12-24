"use client";

import { FieldDialog } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { count } from "../../../../../../lib/format";
import { useEditAccess } from "../../../../_frame/edit-access";
import { MoreMenu } from "../../../../_frame/more-menu";
import { removeFiles } from "./verse-storage";

/**
 * Removes a recitation's files at once, a whole sura's (`chapter`) or every one, from the ellipsis
 * beside what else is done there, asked first: the
 * dialog names how many files go and that they cannot be brought back. Nothing where there is no
 * file, or for someone who may only read.
 */
export function RemoveFiles({
  reciter,
  name,
  chapter,
  held,
  inStudio = false,
}: {
  reciter: string;
  /** The reciter's name, as the dialog says whose files go. */
  name: string;
  chapter?: number;
  /** How many files there are to remove. */
  held: number;
  /** It is in Studio too, where its files are copies that stay. */
  inStudio?: boolean;
}) {
  const router = useRouter();
  const editable = useEditAccess();
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!editable || held === 0) return null;
  const files = held === 1 ? "1 file" : `${count(held)} files`;
  const label = chapter === undefined ? "Remove all files" : "Remove its files";
  return (
    <>
      <MoreMenu
        variant="glass"
        label={chapter === undefined ? "More for its files" : `More for sura ${chapter}`}
        items={[
          {
            title: label,
            destructive: true,
            onSelect: () => {
              setWhy(null);
              setOpen(true);
            },
          },
        ]}
      />
      <FieldDialog
        open={open}
        onClose={() => setOpen(false)}
        title={chapter === undefined ? label : `Remove sura ${chapter}'s files`}
        note={`${name}'s ${files}${chapter === undefined ? "" : ` in sura ${chapter}`} are deleted and cannot be brought back. Readers skip those verses until others are added.${inStudio ? " Its files in Studio stay." : ""}`}
        destructive
        busy={pending}
        error={why ?? undefined}
        saveLabel="Remove"
        onSave={() =>
          start(async () => {
            const failed = await removeFiles(reciter, chapter).catch(() => "Not removed.");
            if (failed) {
              setWhy(failed);
              router.refresh();
              return;
            }
            setOpen(false);
            router.refresh();
          })
        }
      />
    </>
  );
}
