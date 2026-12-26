"use client";

import { GlyphButton, HistoryGlyph, Tooltip } from "@ws/ui";
import { HISTORY } from "../../content/history";
import { useHistory } from "./history";

/**
 * The way to History as a glyph, at the trailing end of the Scripture bar beside Bookmarks. It
 * raises History as a sheet over what is open, as Bookmarks rises.
 */
export function HistoryBarButton() {
  const history = useHistory();
  return (
    <Tooltip label={HISTORY}>
      <GlyphButton variant="glass" aria-label={HISTORY} onClick={() => history?.open()}>
        <HistoryGlyph aria-hidden />
      </GlyphButton>
    </Tooltip>
  );
}
