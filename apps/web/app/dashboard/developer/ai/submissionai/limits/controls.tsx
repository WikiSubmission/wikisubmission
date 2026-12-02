"use client";

import { Button, Card, Fact, Facts, FieldDialog, Help, HStack, Text, VStack } from "@ws/ui";
import { useState, useTransition } from "react";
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
      <Text font="caption">Changes apply immediately. Daily allowances reset at midnight UTC.</Text>
    </VStack>
  );
}

export function AllowanceResets({
  loadAccounts = findResetAccounts,
}: {
  loadAccounts?: (query: string, offset?: number) => Promise<ResetAccountPage>;
} = {}) {
  const [selected, setSelected] = useState<ResetAccount[]>([]);
  const [picker, setPicker] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const reset = (everyone: boolean) =>
    start(async () => {
      const result = await resetAiAllowances(everyone ? null : selected.map((a) => a.id)).catch(
        () => ({ error: "The allowance was not reset.", reset: [] as string[] }),
      );
      setFailed(Boolean(result.error));
      setMessage(
        result.error ??
          (everyone
            ? "Everyone's daily allowance was reset."
            : `${result.reset.length} ${result.reset.length === 1 ? "account" : "accounts"} reset.`),
      );
      if (!result.error || result.reset.length)
        setSelected((previous) =>
          everyone ? [] : previous.filter((a) => !result.reset.includes(a.id)),
        );
      if (!result.error) setConfirm(false);
    });
  return (
    <VStack spacing="md">
      <Card>
        <VStack spacing="md">
          <HStack wrap>
            <Button disabled={pending} onClick={() => setPicker(true)}>
              {selected.length ? `Change accounts (${selected.length})` : "Choose accounts"}
            </Button>
            <Button
              variant="primary"
              disabled={pending || !selected.length}
              onClick={() => reset(false)}
            >
              Reset selected
            </Button>
          </HStack>
          <Text font="subhead" className="wrap-anywhere">
            {selected.length
              ? `${selected
                  .slice(0, 3)
                  .map((a) => a.email)
                  .join(", ")}${selected.length > 3 ? ` and ${selected.length - 3} more` : ""}`
              : "Select one or more accounts."}
          </Text>
        </VStack>
      </Card>
      <HStack wrap>
        <Button
          disabled={pending}
          onClick={() => {
            setMessage("");
            setConfirm(true);
          }}
        >
          Reset everyone
        </Button>
        <Help label="allowance resets">
          Restores daily chat allowances. Active answers, burst limits and service usage stay in
          place.
        </Help>
      </HStack>
      {message || pending ? (
        <Text font="caption" color={failed ? "danger" : "secondary"} role="status">
          {pending ? "Resetting" : message}
        </Text>
      ) : null}
      {picker ? (
        <AccountPicker
          load={loadAccounts}
          selected={selected}
          onClose={() => setPicker(false)}
          onDone={(accounts) => {
            setSelected(accounts);
            setPicker(false);
            setMessage("");
          }}
        />
      ) : null}
      <FieldDialog
        open={confirm}
        onClose={() => {
          if (!pending) setConfirm(false);
        }}
        title="Reset everyone?"
        note="Restore daily allowances for all guests and members."
        onSave={() => reset(true)}
        saveLabel="Reset everyone"
        canSave
        busy={pending}
        error={failed ? message : null}
      >
        <Text font="subhead">Answers in progress still count. Service usage stays in place.</Text>
      </FieldDialog>
    </VStack>
  );
}
