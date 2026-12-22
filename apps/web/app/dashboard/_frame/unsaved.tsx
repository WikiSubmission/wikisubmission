"use client";

import { FieldDialog } from "@ws/ui";
import { useRouter } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { leavesPage } from "../../../lib/dashboard/unsaved";

interface Unsaved {
  /** Marks a form as holding something unsaved, or no longer. */
  mark: (id: string, unsaved: boolean) => void;
  /** Goes at once where nothing is unsaved; otherwise asks, and goes on Discard. */
  leave: (go: () => void) => void;
}

const UnsavedContext = createContext<Unsaved>({ mark: () => {}, leave: (go) => go() });

/**
 * Says whether the form calling it holds something its owner would lose by leaving. While it does,
 * lowering its sheet, a link to another page and closing the tab each ask first. A form's own save
 * goes on through the router and is never asked.
 */
export function useUnsaved(unsaved: boolean) {
  const { mark } = useContext(UnsavedContext);
  const id = useId();
  useEffect(() => {
    mark(id, unsaved);
    return () => mark(id, false);
  }, [id, unsaved, mark]);
}

/** The way out for what leaves without a link, as a sheet lowering does. */
export const useLeave = () => useContext(UnsavedContext).leave;

/**
 * Asks once before unsaved work is lost, for every form under the dashboard (`useUnsaved`). The
 * browser's own Back is not caught, since the router has no way to hold it.
 */
export function UnsavedGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const held = useRef(new Set<string>());
  const [holding, setHolding] = useState(false);
  const [asking, setAsking] = useState(false);
  const onward = useRef<(() => void) | null>(null);

  const mark = useCallback((id: string, unsaved: boolean) => {
    if (unsaved) held.current.add(id);
    else held.current.delete(id);
    setHolding(held.current.size > 0);
  }, []);
  const leave = useCallback((go: () => void) => {
    if (!held.current.size) return go();
    onward.current = go;
    setAsking(true);
  }, []);
  const value = useMemo(() => ({ mark, leave }), [mark, leave]);

  useEffect(() => {
    if (!holding) return;
    const onUnload = (event: BeforeUnloadEvent) => {
      if (held.current.size) event.preventDefault();
    };
    const onClick = (event: MouseEvent) => {
      if (!held.current.size || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element).closest?.("a");
      if (!link?.href || (link.target && link.target !== "_self")) return;
      if (link.hasAttribute("download") || !leavesPage(link.href, window.location.href)) return;
      event.preventDefault();
      event.stopPropagation();
      // Pressed again on Discard, so whatever else the link does on a press still happens.
      leave(() => (link.isConnected ? link.click() : router.push(link.href)));
    };
    window.addEventListener("beforeunload", onUnload);
    // On the window as the press comes down, before any link or sheet acts on it.
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      window.removeEventListener("click", onClick, true);
    };
  }, [holding, leave, router]);

  return (
    <UnsavedContext.Provider value={value}>
      {children}
      <FieldDialog
        open={asking}
        onClose={() => setAsking(false)}
        title="Discard changes"
        note="What is not saved is lost."
        destructive
        saveLabel="Discard"
        cancelLabel="Keep editing"
        onSave={() => {
          setAsking(false);
          held.current.clear();
          onward.current?.();
          onward.current = null;
        }}
      />
    </UnsavedContext.Provider>
  );
}
