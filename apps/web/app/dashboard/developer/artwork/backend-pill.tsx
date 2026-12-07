import { Pill } from "@ws/ui";
import { supabaseEnv } from "../../../../lib/auth/env";
import { isLocalBackend } from "../../../../lib/dashboard/artwork";
import { TrailAside } from "../../_frame/tool-panel";

/**
 * Says which copy the Graphics tool is looking at when that is not what a reader would assume, as
 * the system marks a standing condition: a Pill at the trailing end of the panel's trail, the
 * label one word and the sentence its full text, in its tooltip and its accessible name. Prompts, runs, pictures and links belong to the
 * copy that wrote them, so on a server on this machine that uses production (`pnpm dev:prod`)
 * everything is real and as it should be (a success pill, Production), and on a database on this
 * machine what is made is a sandbox that goes nowhere (a danger pill, Local: not on the site,
 * links that only work here). Nothing shows on the live site, and it names no address, since the
 * site's address is not settled.
 */
export function BackendPill() {
  const local = isLocalBackend(supabaseEnv().url);
  if (!local && process.env.NODE_ENV !== "development") return null;
  return (
    <TrailAside>
      {local ? (
        <Pill
          tone="danger"
          fullText="Pictures made here stay on this machine, and their links only work here."
        >
          Local
        </Pill>
      ) : (
        <Pill
          tone="success"
          fullText="This server runs on your machine but uses production, so what you make, change or remove here is real."
        >
          Production
        </Pill>
      )}
    </TrailAside>
  );
}
