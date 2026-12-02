import type { ReactNode } from "react";
import { TrackInAddress } from "../../components/music/track-in-address";

/** Every Music page, the track playing in its address. */
export default function MusicLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <TrackInAddress />
      {children}
    </>
  );
}
