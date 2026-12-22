// The AI function's entry. The Supabase functions runtime serves it at /functions/v1/ai; a plain
// Deno host (the production image) serves it on PORT. See handler.ts for what it answers.
//
// On a plain Deno host the writers run beside the answers (writers/runner.ts): the functions
// runtime stops a worker between requests, so it never runs them. AI_WRITERS=off keeps them off,
// as `pnpm db ai:serve` does unless asked, so a local server never spends on the schedule. The
// music studio (studio/runner.ts) runs there too wherever ELEVENLABS_API_KEY is set, since a person
// asks for everything it makes.
import { env } from "../_shared/env.ts";
import { warn } from "../_shared/log.ts";
import { elevenLabsKey } from "./elevenlabs.ts";
import { handle } from "./handler.ts";
import { BATCH_MS, serviceDb } from "./library/db.ts";
import { drainOnTerm } from "./serve.ts";
import { startStudio, studioIn } from "./studio/runner.ts";
import { jobsIn, startWriters } from "./writers/runner.ts";
import { todayStore, todayWriter } from "./writers/today.ts";

const port = Number(env("PORT", "optional") ?? "");
const server = port ? Deno.serve({ port }, handle) : Deno.serve(handle);

const stops: Array<() => Promise<void>> = [];
if (port && env("AI_WRITERS", "optional") !== "off") {
  try {
    const db = serviceDb(BATCH_MS);
    stops.push(startWriters(jobsIn(db), [todayWriter(todayStore(db))]));
  } catch (error) {
    warn("ai writers: not started", error);
  }
}
if (port && elevenLabsKey()) {
  try {
    stops.push(startStudio(studioIn(serviceDb(BATCH_MS))));
  } catch (error) {
    warn("ai studio: not started", error);
  }
}
drainOnTerm(server, undefined, undefined, { stops });
