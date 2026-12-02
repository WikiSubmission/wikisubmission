"use client";

import { Button, Option, OptionList, SearchField, Sheet, Text, VStack } from "@ws/ui";
import { useEffect, useRef, useState } from "react";
import { TRY_AGAIN } from "../../../../../../content/errors";
import { findResetAccounts } from "./actions";
import { MAX_RESET_ACCOUNTS, type ResetAccount, type ResetAccountPage } from "./fields";

/** Selection stays in the sheet until Done; searching never clears selected accounts. */
export function AccountPicker({
  selected,
  onDone,
  onClose,
  load = findResetAccounts,
}: {
  selected: ResetAccount[];
  onDone: (accounts: ResetAccount[]) => void;
  onClose: () => void;
  load?: (query: string, offset?: number) => Promise<ResetAccountPage>;
}) {
  const [draft, setDraft] = useState(selected);
  const [query, setQuery] = useState("");
  const [accounts, setAccounts] = useState<ResetAccount[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const ticket = useRef(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: retry repeats the same account search after a failed read
  useEffect(() => {
    const mine = ++ticket.current;
    let active = true;
    setLoading(true);
    setAccounts([]);
    setError("");
    setMore(false);
    const timer = setTimeout(
      async () => {
        try {
          const page = await load(query);
          if (active && mine === ticket.current) {
            setAccounts(page.accounts);
            setMore(page.more);
          }
        } catch {
          if (active) setError("Accounts could not be loaded.");
        } finally {
          if (active) setLoading(false);
        }
      },
      query ? 250 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, load, retry]);
  const next = async () => {
    const mine = ticket.current;
    setLoading(true);
    setError("");
    try {
      const page = await load(query, accounts.length);
      if (mine === ticket.current) {
        setAccounts((previous) => [
          ...previous,
          ...page.accounts.filter((a) => !previous.some((p) => p.id === a.id)),
        ]);
        setMore(page.more);
      }
    } catch {
      if (mine === ticket.current) setError("Accounts could not be loaded.");
    } finally {
      if (mine === ticket.current) setLoading(false);
    }
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title="Choose accounts"
      anchor="top"
      footer={
        <>
          <Button disabled={!draft.length} onClick={() => setDraft([])}>
            Clear selection
          </Button>
          <Button variant="primary" onClick={() => onDone(draft)}>
            Done{draft.length ? ` (${draft.length})` : ""}
          </Button>
        </>
      }
    >
      <VStack spacing="md">
        <SearchField
          aria-label="Search accounts"
          placeholder="Search names or emails"
          value={query}
          onChange={setQuery}
        />
        {accounts.length ? (
          <OptionList aria-label="Accounts to reset">
            {accounts.map((account) => {
              const chosen = draft.some((a) => a.id === account.id);
              return (
                <Option
                  key={account.id}
                  className="wrap-anywhere"
                  title={account.email}
                  subtitle={account.name}
                  selected={chosen}
                  disabled={loading || (!chosen && draft.length >= MAX_RESET_ACCOUNTS)}
                  onClick={() =>
                    setDraft((previous) =>
                      chosen ? previous.filter((a) => a.id !== account.id) : [...previous, account],
                    )
                  }
                />
              );
            })}
          </OptionList>
        ) : null}
        {loading ? (
          <Text font="subhead" role="status">
            Loading accounts
          </Text>
        ) : null}
        {error ? (
          <VStack spacing="sm">
            <Text font="subhead" color="danger" role="alert">
              {error}
            </Text>
            <Button onClick={() => (accounts.length ? void next() : setRetry((n) => n + 1))}>
              {TRY_AGAIN}
            </Button>
          </VStack>
        ) : null}
        {!loading && !error && !accounts.length ? (
          <Text font="subhead">No accounts found.</Text>
        ) : null}
        {more && !error ? (
          <Button disabled={loading} onClick={() => void next()}>
            More accounts
          </Button>
        ) : null}
        {draft.length >= MAX_RESET_ACCOUNTS ? (
          <Text font="caption">Choose up to {MAX_RESET_ACCOUNTS} accounts at once.</Text>
        ) : null}
      </VStack>
    </Sheet>
  );
}
