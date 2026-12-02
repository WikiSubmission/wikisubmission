"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { Viewer } from "./server";

interface ViewerState {
  /** Null while unknown or signed out; `loading` tells them apart. */
  viewer: Viewer | null;
  loading: boolean;
}

/** The viewer, and the way to read them again after a change the navbar shows (their picture). */
type ViewerContextValue = ViewerState & { reload: () => void };

const ViewerContext = createContext<ViewerContextValue>({
  viewer: null,
  loading: true,
  reload: () => {},
});

/**
 * Who is signed in, for any client component on the site. Fetched once after mount so static
 * pages stay static; a signed-out visitor costs one small request.
 */
export function ViewerProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ViewerState>({ viewer: null, loading: true });
  const [read, setRead] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `read` asks for the viewer again
  useEffect(() => {
    let live = true;
    fetch("/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { viewer: null }))
      .then((data: { viewer: Viewer | null }) => {
        if (live) setState({ viewer: data.viewer, loading: false });
      })
      .catch(() => {
        if (live) setState({ viewer: null, loading: false });
      });
    return () => {
      live = false;
    };
  }, [read]);
  const reload = useCallback(() => setRead((n) => n + 1), []);
  const value = useMemo(() => ({ ...state, reload }), [state, reload]);
  return <ViewerContext.Provider value={value}>{children}</ViewerContext.Provider>;
}

export const useViewer = () => useContext(ViewerContext);
