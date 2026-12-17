// The wire contract as data: the values both apps copy from the shared contract
// (`packages/db/supabase/functions/_shared/contract`), written to `contract.gen.json` beside it,
// which the iOS and Android tests read rather than the TypeScript's own text. Run after a change to
// the contract; `--check` (in `pnpm check`) fails when the file is stale.
import { readFileSync, writeFileSync } from "node:fs";

const dir = new URL("../packages/db/supabase/functions/_shared/contract/", import.meta.url);
const [ai, notifications, packs, practices] = await Promise.all(
  ["ai.ts", "notifications.ts", "packs.ts", "practices.ts"].map(
    (f) => import(new URL(f, dir).href),
  ),
);

const contract = {
  packs: { format: packs.PACK_FORMAT, ids: [...packs.PACK_IDS], tables: packs.PACK_TABLES },
  notifications: {
    master: notifications.MASTER_PREFERENCE,
    lead: notifications.LEAD_PREFERENCE,
    sound: notifications.SOUND_PREFERENCE,
    leads: [...notifications.PRAYER_LEADS],
    sounds: notifications.NOTIFICATION_SOUNDS.map((s) => ({ id: s.id, title: s.title })),
    groups: Object.keys(notifications.STREAM_GROUPS),
    switchedGroups: [...notifications.SWITCHED_GROUPS],
    streams: notifications.STREAMS.map((s) => ({ key: s.key, group: s.group, default: s.default })),
  },
  chat: {
    maxTurns: ai.MAX_TURNS,
    maxTurnChars: ai.MAX_TURN_CHARS,
    maxVerseCards: ai.MAX_VERSE_CARDS,
    verseLanguages: Object.keys(ai.VERSE_LANGUAGES),
  },
  // In the contract's order, which the apps' lists keep.
  prayerLabels: Object.entries(practices.PRAYER_LABELS).map(([event, label]) => ({ event, label })),
};

const file = new URL("contract.gen.json", dir);
const text = `${JSON.stringify(contract, null, 2)}\n`;
if (process.argv.includes("--check")) {
  let kept = "";
  try {
    kept = readFileSync(file, "utf8");
  } catch {}
  if (kept !== text) {
    console.error("contract.gen.json is stale: run node scripts/contract.mjs");
    process.exit(1);
  }
  console.log("contract.gen.json is current");
} else {
  writeFileSync(file, text);
  console.log("wrote contract.gen.json");
}
