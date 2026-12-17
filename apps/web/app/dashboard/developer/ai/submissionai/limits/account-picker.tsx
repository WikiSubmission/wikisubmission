"use client";

import {
  Button,
  EmptyState,
  Option,
  OptionList,
  Sheet,
  ThinkingStar,
  useToast,
  VStack,
} from "@ws/ui";
import { useEffect, useRef, useState } from "react";
import { TRY_AGAIN } from "../../../../../../content/errors";
import { DashboardSearch } from "../../../../_frame/dashboard-search";
import { findResetAccounts } from "./actions";
import { MAX_RESET_ACCOUNTS, type ResetAccount, type ResetAccountPage } from "./fields";

/**
 * Selection stays in the sheet until Done; searching never clears selected accounts, and the
 * accounts found stay while the next search is read. Past the cap a choice is refused in a toast.
 */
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
  // The sheet stands in the top layer, so its toast is drawn inside it.
  const { toast, show } = useToast({ inline: true });
  // biome-ignore lint/correctness/useExhaustiveDependencies: retry repeats the same account search after a failed read
  useEffect(() => {
    const mine = ++ticket.current;
    let active = true;
    setLoading(true);
    setError("");
    const timer = setTimeout(
      async () => {
        try {
          const page = await load(query);
          if (active && mine === ticket.current) {
            setAccounts(page.accounts);
            setMore(page.more);
          }
        } catch {
          if (active) {
            setAccounts([]);
            setMore(false);
            setError("Accounts could not be loaded.");
          }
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
      if (mine === ticket.current) show("More accounts could not be loaded.", "danger");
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
        <DashboardSearch
          aria-label="Search accounts"
          placeholder="Find by name or email"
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
                  title={account.name || account.email}
                  {...(account.name ? { subtitle: account.email } : {})}
                  selected={chosen}
                  onClick={() => {
                    if (!chosen && draft.length >= MAX_RESET_ACCOUNTS) {
                      show(`Choose up to ${MAX_RESET_ACCOUNTS} accounts at once.`, "danger");
                      return;
                    }
                    setDraft((previous) =>
                      chosen ? previous.filter((a) => a.id !== account.id) : [...previous, account],
                    );
                  }}
                />
              );
            })}
          </OptionList>
        ) : loading ? (
          <ThinkingStar />
        ) : error ? (
          <EmptyState action={<Button onClick={() => setRetry((n) => n + 1)}>{TRY_AGAIN}</Button>}>
            {error}
          </EmptyState>
        ) : (
          <EmptyState>{query ? "No accounts match." : "No accounts yet."}</EmptyState>
        )}
        {more ? (
          <Button disabled={loading} onClick={() => void next()}>
            More accounts
          </Button>
        ) : null}
        {toast}
      </VStack>
    </Sheet>
  );
}
