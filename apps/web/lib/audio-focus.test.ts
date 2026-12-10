import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { AUDIO_CHANNEL, holdAudio, takeAudio } from "./audio-focus.ts";

// Another tab of the site, and what this one's two players were asked to do.
let tab: BroadcastChannel;
let asked: string[];
let release: Array<() => void>;

beforeEach(() => {
  tab = new BroadcastChannel(AUDIO_CHANNEL);
  asked = [];
  release = (["music", "recitation"] as const).map((owner) =>
    holdAudio(
      owner,
      () => asked.push(`stop ${owner}`),
      () => asked.push(`pause ${owner}`),
    ),
  );
});

afterEach(() => {
  for (const r of release) r();
  tab.close();
});

/** Long enough for a message between channels to arrive. */
const delivered = () => new Promise((done) => setTimeout(done, 50));

test("a sound beginning stops the other on the page, not itself", () => {
  takeAudio("music");
  assert.deepEqual(asked, ["stop recitation"]);
});

test("a sound beginning is told to the other tabs", async () => {
  const heard: unknown[] = [];
  tab.onmessage = (e) => heard.push(e.data);
  takeAudio("recitation");
  await delivered();
  assert.deepEqual(heard, ["recitation"]);
});

test("a sound beginning in another tab pauses what plays here and stops nothing", async () => {
  tab.postMessage("music");
  await delivered();
  assert.deepEqual(asked, ["pause music", "pause recitation"]);
});

test("a player released is no longer asked", async () => {
  for (const r of release) r();
  takeAudio("music");
  tab.postMessage("music");
  await delivered();
  assert.deepEqual(asked, []);
});
