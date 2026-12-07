"use client";

import { Button, FieldDialog, Input, Select, Text, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { RECITATION_LANGUAGES } from "../../../../lib/quran/recitations";
import { EditOnly } from "../../_frame/edit-access";
import { addRecitation } from "./actions";

/**
 * A new recitation: its language, its reciter's name and the short name the player shows, each
 * under its own heading in one dialog, Save closed until there is a name. A save goes to the new
 * recitation's sheet, where its files are added; a refusal keeps the dialog and says why.
 */
export function AddRecitation() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState("arabic");
  const [name, setName] = useState("");
  const [short, setShort] = useState("");
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const begin = () => {
    setLanguage("arabic");
    setName("");
    setShort("");
    setWhy(null);
    setOpen(true);
  };
  const save = () =>
    start(async () => {
      const made = await addRecitation(name, language, short).catch(() => ({
        error: NOT_SAVED_SHORT,
      }));
      if ("error" in made) {
        setWhy(made.error);
        return;
      }
      setOpen(false);
      router.push(made.href);
    });
  const field = (heading: string, control: React.ReactNode) => (
    <VStack spacing="xs">
      <Text as="h3" font="label-sm">
        {heading}
      </Text>
      {control}
    </VStack>
  );
  return (
    <EditOnly>
      <Button onClick={begin}>Add a recitation</Button>
      <FieldDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Add a recitation"
        saveLabel="Add"
        onSave={save}
        canSave={Boolean(name.trim())}
        busy={pending}
        error={why}
      >
        <VStack spacing="md">
          {field(
            "Language",
            <Select
              aria-label="Language"
              value={language}
              disabled={pending}
              onChange={(e) => setLanguage(e.target.value)}
            >
              {RECITATION_LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </Select>,
          )}
          {field(
            "Reciter name",
            <Input
              aria-label="Reciter name"
              data-autofocus
              value={name}
              maxLength={80}
              placeholder="Mishary Rashid Alafasy"
              disabled={pending}
              onChange={(e) => setName(e.target.value)}
            />,
          )}
          {field(
            "Short name",
            <Input
              aria-label="Short name"
              value={short}
              maxLength={30}
              placeholder="Mishary"
              disabled={pending}
              onChange={(e) => setShort(e.target.value)}
            />,
          )}
        </VStack>
      </FieldDialog>
    </EditOnly>
  );
}
