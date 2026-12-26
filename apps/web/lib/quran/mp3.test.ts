import assert from "node:assert/strict";
import { test } from "node:test";
import { joinMp3, type Mp3Sound, mp3Sound, unlikeMost } from "./mp3.ts";

type Bytes = Uint8Array<ArrayBuffer>;
const glue = (...parts: (Uint8Array | number[])[]): Bytes => {
  const all = parts.map((p) => Uint8Array.from(p));
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of all) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
/** Frames of MPEG 1 Layer III, mono, 128 kbps at 44100, each 417 bytes, marked by a last byte. */
const frame = (mark: number, third = 0x90) => {
  const f = new Uint8Array(417);
  f.set([0xff, 0xfb, third, 0xc0]);
  f[416] = mark;
  return f;
};
const described = () => {
  const f = frame(0);
  f.set(
    [..."Info"].map((c) => c.charCodeAt(0)),
    21,
  );
  return f;
};
const id3 = [0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 4, 9, 9, 9, 9];
const id3v1 = new Uint8Array(128);
id3v1.set([0x54, 0x41, 0x47]);
const sound = (b: Bytes) => {
  const s = mp3Sound(b);
  assert.ok(s);
  return s as Mp3Sound;
};

test("a file gives its frames alone, without its tags or the frame that describes it", () => {
  const s = sound(glue(id3, described(), frame(1), frame(2), id3v1));
  assert.equal(s.frames, 2);
  assert.deepEqual([...s.bytes], [...glue(frame(1), frame(2))]);
});
test("a frame cut short at the end is left out, and padding before the first is passed over", () => {
  const s = sound(glue(id3, new Uint8Array(300), frame(1), frame(2), frame(3).subarray(0, 200)));
  assert.equal(s.frames, 2);
});
test("what is not an MP3 is refused", () => {
  assert.equal(mp3Sound(new Uint8Array(4000)), null);
  assert.equal(
    mp3Sound(
      glue(
        [..."RIFF"].map((c) => c.charCodeAt(0)),
        new Uint8Array(900),
      ),
    ),
    null,
  );
  assert.equal(mp3Sound(new Uint8Array(0)), null);
});
test("verses join in order under one tag and one frame that counts them", () => {
  const joined = joinMp3([sound(glue(frame(1), frame(2))), sound(glue(described(), frame(3)))], {
    TIT2: "Chapter 1, The Key",
  });
  const whole = glue(...joined.parts);
  assert.equal(whole.length, joined.bytes);
  assert.equal(String.fromCharCode(...whole.subarray(0, 3)), "ID3");
  const again = sound(whole);
  assert.equal(again.frames, 3);
  assert.deepEqual([...again.bytes], [...glue(frame(1), frame(2), frame(3))]);
  assert.equal(joined.seconds.toFixed(4), ((3 * 1152) / 44100).toFixed(4));
  const at = new TextDecoder("latin1").decode(whole).indexOf("Info");
  assert.equal(new DataView(whole.buffer).getUint32(at + 8), 3);
});
// A frame at 48000 is shorter for the same bitrate.
const faster = () => sound(frame(1, 0x94).slice(0, 384));
test("one of another sample rate is told by its place, with the kind to make it", () => {
  const sounds = [sound(frame(1)), sound(frame(2)), faster()];
  assert.deepEqual(unlikeMost(sounds), { at: [2], as: { rate: 44100, mono: true, kbps: 128 } });
  assert.throws(() => joinMp3(sounds, {}));
});
test("where the first is the odd one, it is told and not those after it", () => {
  assert.deepEqual(unlikeMost([sound(frame(1)), faster(), faster()]), {
    at: [0],
    as: { rate: 48000, mono: true, kbps: 128 },
  });
  assert.equal(unlikeMost([sound(frame(1)), sound(frame(2))]), null);
});
test("one whose frames vary is matched at a bitrate that holds their average", () => {
  // The same kind at 160 kbps, which is 522 bytes a frame.
  const fuller = new Uint8Array(522);
  fuller.set([0xff, 0xfb, 0xa0, 0xc0]);
  const varied = sound(glue(frame(1), fuller, frame(2), fuller));
  assert.equal(varied.steady, false);
  assert.equal(unlikeMost([varied, varied, faster()])?.as.kbps, 160);
});
