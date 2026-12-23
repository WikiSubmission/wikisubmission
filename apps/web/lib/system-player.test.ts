import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  leaveSystem,
  placeInSystem,
  setSystemControls,
  speakInSystem,
  tellSystem,
} from "./system-player.ts";

const session = {
  metadata: null as { title: string } | null,
  place: undefined as MediaPositionState | undefined,
  handlers: new Map<string, unknown>(),
  setPositionState(state?: MediaPositionState) {
    this.place = state;
  },
  setActionHandler(action: string, handler: unknown) {
    if (action === "seekto") throw new TypeError("not offered");
    this.handlers.set(action, handler);
  },
};
Object.defineProperty(globalThis, "navigator", {
  value: { mediaSession: session },
  configurable: true,
});
Object.assign(globalThis, {
  MediaMetadata: class {
    constructor(item: object) {
      Object.assign(this, item);
    }
  },
});

const track = { title: "Open Road", artist: "Yusuf", artwork: [] };
const verse = { title: "Verse 1:1", artist: "Callum", artwork: [] };

beforeEach(() => {
  leaveSystem("music");
  leaveSystem("recitation");
});

test("a player with nothing in it never clears what the other plays", () => {
  tellSystem("music", track);
  leaveSystem("recitation");
  assert.equal(session.metadata?.title, "Open Road");
});

test("the player that began last holds the system's, its buttons and its place", () => {
  const step = () => {};
  tellSystem("music", track);
  setSystemControls("music", { nexttrack: step, seekforward: step });
  tellSystem("recitation", verse);
  setSystemControls("recitation", { nexttrack: step });
  speakInSystem("recitation");
  // The music let go as the recitation began.
  leaveSystem("music");
  placeInSystem("music", { currentTime: 1, duration: 9, playbackRate: 1 });
  assert.equal(session.metadata?.title, "Verse 1:1");
  assert.equal(session.handlers.get("seekforward"), null);
  assert.equal(session.handlers.get("nexttrack"), step);
  assert.equal(session.place, undefined);
});

test("a verse brought back paused waits for the music, and is shown once that is gone", () => {
  const step = () => {};
  tellSystem("music", track);
  tellSystem("recitation", verse);
  setSystemControls("recitation", { stop: step });
  assert.equal(session.metadata?.title, "Open Road");
  leaveSystem("music");
  assert.equal(session.metadata?.title, "Verse 1:1");
  assert.equal(session.handlers.get("stop"), step);
});

test("the place waits for the file's length and never runs past it", () => {
  tellSystem("music", track);
  placeInSystem("music", { currentTime: 0, duration: Number.NaN, playbackRate: 1 });
  assert.equal(session.place, undefined);
  placeInSystem("music", { currentTime: 200, duration: 157, playbackRate: 1 });
  assert.deepEqual(session.place, { duration: 157, playbackRate: 1, position: 157 });
});

test("a length the site knows stands until the file tells its own", () => {
  tellSystem("music", { ...track, length: 183 });
  placeInSystem("music", { currentTime: 0, duration: Number.NaN, playbackRate: 1 });
  assert.equal(session.place?.duration, 183);
  placeInSystem("music", { currentTime: 0, duration: 182.6, playbackRate: 1 });
  assert.equal(session.place?.duration, 182.6);
  // The next item says none, and never the last one's.
  tellSystem("music", track);
  placeInSystem("music", { currentTime: 0, duration: Number.NaN, playbackRate: 1 });
  assert.equal(session.place, undefined);
});

test("a player that stops leaves the system's empty", () => {
  tellSystem("music", track);
  setSystemControls("music", { play: () => {} });
  leaveSystem("music");
  assert.equal(session.metadata, null);
  assert.equal(session.handlers.get("play"), null);
});
