import "server-only";

import { isUuid, type Row } from "@ws/db";
import { authClient } from "../../../../lib/auth/server";
import { type Feature, LIVE_PLATFORMS } from "./fields";

/** An edition with its features, in the order drawn. */
export type Edition = Row<"whats_new_editions"> & { features: Feature[] };

const FEATURES = "features:whats_new_features(id, title, body, symbol, image_url, href, position)";

/** The features in the order drawn: by place, then by id, as `whats_new_for` orders them. */
function drawn(
  row: Row<"whats_new_editions"> & { features: Array<Feature & { position: number }> },
): Edition {
  return {
    ...row,
    features: [...row.features]
      .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))
      .map(({ position: _, ...f }) => f),
  };
}

/** The version's numbers, to rank by: 4.10 above 4.9. */
const parts = (version: string) => version.split(".").map(Number);
const newer = (a: Edition, b: Edition) => {
  const [x, y] = [parts(a.version), parts(b.version)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (y[i] ?? 0) - (x[i] ?? 0);
  return 0;
};

/** When an edition last came forward: published, or begun while a draft. */
const latest = (e: Edition) => Date.parse(e.published_at ?? e.created_at);

/**
 * Every edition of the platforms that have an app, drafts too, the latest first across both apps,
 * so a new one is at the head whichever app it is for, as a developer reads them.
 */
export async function editionRows(): Promise<Edition[]> {
  const db = await authClient();
  const { data, error } = await db
    .from("whats_new_editions")
    .select(`*, ${FEATURES}`)
    .in("platform", LIVE_PLATFORMS)
    .limit(500);
  if (error) throw new Error(`editions: ${error.message}`);
  return (data ?? []).map(drawn).sort((a, b) => latest(b) - latest(a) || newer(a, b));
}

/** One edition by its id, or null. */
export async function editionById(id: string): Promise<Edition | null> {
  if (!isUuid(id)) return null;
  const db = await authClient();
  const { data, error } = await db
    .from("whats_new_editions")
    .select(`*, ${FEATURES}`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`edition: ${error.message}`);
  return data ? drawn(data) : null;
}
