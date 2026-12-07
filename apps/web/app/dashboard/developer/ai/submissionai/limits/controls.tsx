"use client";

import { Button, Fact, Facts, FieldDialog, Help, HStack, useToast, VStack } from "@ws/ui";
import { useState, useTransition } from "react";
import { count } from "../../../../../../lib/format";
import { EditableFact } from "../../../../_frame/editable-fact";
import { Group } from "../../../../_frame/tab-page";
import { AccountPicker } from "./account-picker";
import { findResetAccounts, resetAiAllowances, saveAiLimit } from "./actions";
import {
  type AiLimits,
  editedLimit,
  LIMIT_FIELDS,
  LIMIT_GROUPS,
  type ResetAccount,
  type ResetAccountPage,
  shownLimit,
} from "./fields";

export function LimitControls({ limits, editable }: { limits: AiLimits; editable: boolean }) {
  return (
    <VStack spacing="lg">
      {LIMIT_GROUPS.map((group) => (
        <Group key={group.id} id={`${group.id}-limits`} title={group.title}>
          <Facts label={`${group.title} AI limits`}>
            {LIMIT_FIELDS.filter((field) => field.group === group.id).map((field) => (
              <Fact
                key={field.key}
                name={
                  <HStack spacing="xs">
                    <span>{field.title}</span>
                    <Help label={`${group.title} ${field.title}`}>{field.help}</Help>
                  </HStack>
                }
              >
                <EditableFact
                  label={`${group.title}: ${field.title}`}
                  value={editedLimit(field, limits[field.key])}
                  shown={shownLimit(field, limits[field.key])}
                  editable={editable}
                  field={{ kind: "text", maxLength: 11 }}
                  save={(next) => saveAiLimit(field.key, next)}
                />
              </Fact>
            ))}
          </Facts>
        </Group>
      ))}
    </VStack>
  );
}

/** What a reset leaves as it is, said once in either question. */
const KEPT = "Answers in progress, burst limits and service usage stay as they are.";

/**
 * Restores daily allowances, for the accounts chosen or for everyone. Each asks first, since a
 * reset cannot be taken back; a refusal stays in the question, and what came of it is a toast.
 */
export function AllowanceResets({
  loadAccounts = findResetAccounts,
}: {
  loadAccounts?: (query: string, offset?: number) => Promise<ResetAccountPage>;
} = {}) {
  const [selected, setSelected] = useState<ResetAccount[]>([]);
  const [picker, setPicker] = useState(false);
  const [asking, setAsking] = useState<"selected" | "everyone" | null>(null);
  const [why, setWhy] = useState("");
  const [pending, start] = useTransition();
  const { toast, show } = useToast();
  const reset = (everyone: boolean) =>
    start(async () => {
      setWhy("");
      const result = await resetAiAllowances(everyone ? null : selected.map((a) => a.id)).catch(
        () => ({ error: "The allowance was not reset.", reset: [] as string[] }),
      );
      if (!result.error || result.reset.length)
        setSelected((previous) =>
          everyone ? [] : previous.filter((a) => !result.reset.includes(a.id)),
        );
      if (result.error) {
        setWhy(result.error);
        return;
      }
      setAsking(null);
      show(
        everyone
          ? "Everyone's daily allowance was reset."
          : `${count(result.reset.length)} ${result.reset.length === 1 ? "account" : "accounts"} reset.`,
      );
    });
  const accounts = `${count(selected.length)} ${selected.length === 1 ? "account" : "accounts"}`;
  return (
    <VStack spacing="md">
      <Facts label="Allowances">
        <Fact name="Daily reset">Midnight UTC</Fact>
        <Fact name="Selected">
          {selected.length
            ? `${selected
                .slice(0, 3)
                .map((a) => a.name || a.email)
                .join(", ")}${selected.length > 3 ? ` and ${count(selected.length - 3)} more` : ""}`
            : "None"}
        </Fact>
      </Facts>
      <HStack wrap>
        <Button disabled={pending} onClick={() => setPicker(true)}>
          Choose
        </Button>
        <Button
          variant="primary"
          disabled={pending || !selected.length}
          onClick={() => {
            setWhy("");
            setAsking("selected");
          }}
        >
          Reset selected
        </Button>
        <Button
          disabled={pending}
          onClick={() => {
            setWhy("");
            setAsking("everyone");
          }}
        >
          Reset everyone
        </Button>
      </HStack>
      {picker ? (
        <AccountPicker
          load={loadAccounts}
          selected={selected}
          onClose={() => setPicker(false)}
          onDone={(chosen) => {
            setSelected(chosen);
            setPicker(false);
          }}
        />
      ) : null}
      <FieldDialog
        open={asking !== null}
        onClose={() => {
          if (!pending) setAsking(null);
        }}
        title={asking === "everyone" ? "Reset everyone" : `Reset ${accounts}`}
        note={
          asking === "everyone"
            ? `Restores the daily allowance of every guest and member. ${KEPT}`
            : `Restores the daily allowance of ${accounts}. ${KEPT}`
        }
        onSave={() => reset(asking === "everyone")}
        saveLabel={asking === "everyone" ? "Reset everyone" : "Reset"}
        destructive
        busy={pending}
        error={why || null}
      />
      {toast}
    </VStack>
  );
}
