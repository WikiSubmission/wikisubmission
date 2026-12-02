import "server-only";

import { authClient } from "../../../../../lib/auth/server";
import { positionsPage } from "./filters";
import { PositionsList } from "./positions-list";

/** The board beneath a position's sheet: the topics in the proposed state, as the tool opens. */
export async function PositionsBoard() {
  const page = await positionsPage(await authClient(), {});
  return <PositionsList filters={{}} page={page} />;
}
