/*
 * Verses' MP3 files joined into one, without encoding them again. An MP3 is a run of frames
 * that each say what they are, so joined frames play as one recording as long as they are all of one
 * kind; the few of another kind are made alike first (`mp3-convert.ts`). What each file carries besides (its tags, and a first frame that only describes that file's
 * own length) is left behind, and one of each is written for the whole.
 */

type Bytes = Uint8Array<ArrayBuffer>;

interface Header {
  /** 1, or 2 for the half rates and 2.5 for the quarter ones. */
  version: 1 | 2 | 2.5;
  rate: number;
  mono: boolean;
  kbps: number;
  /** The frame's length in bytes. */
  size: number;
  /** The first three bytes of a frame of this kind, its bitrate and padding left out. */
  kind: number;
}

const KBPS = {
  1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
} as const;
const RATES = { 1: [44100, 48000, 32000], 2: [22050, 24000, 16000], 2.5: [11025, 12000, 8000] };
const samplesOf = (version: Header["version"]) => (version === 1 ? 1152 : 576);

/** The Layer III frame that begins at a byte, or null where none does. */
function headerAt(b: Bytes, at: number): Header | null {
  const [one, two, three, four] = [b[at], b[at + 1], b[at + 2], b[at + 3]];
  if (one !== 0xff || two === undefined || three === undefined || four === undefined) return null;
  if ((two & 0xe0) !== 0xe0 || ((two >> 1) & 3) !== 1) return null;
  const version = ([2.5, null, 2, 1] as const)[(two >> 3) & 3] ?? null;
  if (!version) return null;
  const kbps = KBPS[version === 1 ? 1 : 2][three >> 4];
  const rate = RATES[version][(three >> 2) & 3];
  if (!kbps || !rate) return null;
  return {
    version,
    rate,
    kbps,
    mono: four >> 6 === 3,
    size: Math.floor(((samplesOf(version) / 8) * kbps * 1000) / rate) + ((three >> 1) & 1),
    kind: (two & 0xfe) | (((three >> 2) & 3) << 8),
  };
}

const ascii = (b: Bytes, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));

/** Where a file's sound begins and ends, past the tags at either end of it. */
function untagged(b: Bytes): [from: number, to: number] {
  let from = 0;
  while (ascii(b, from, 3) === "ID3") {
    const size = [6, 7, 8, 9].reduce((n, i) => (n << 7) | ((b[from + i] ?? 0) & 127), 0);
    from += 10 + size + ((b[from + 5] ?? 0) & 16 ? 10 : 0);
  }
  const to = ascii(b, b.length - 128, 3) === "TAG" ? b.length - 128 : b.length;
  return [from, to];
}

/** How far into a file its first frame may stand, past padding some encoders leave after a tag. */
const SEEK = 65_536;
/** How much of the first frame is looked through for the words that say it only describes the file. */
const DESCRIBES = 64;

/** One file's sound, ready to be joined with others. */
export interface Mp3Sound {
  bytes: Bytes;
  frames: number;
  first: Header;
  /** Whether every frame is of one bitrate. */
  steady: boolean;
}

/** A file's frames alone, or null where it is not an MP3. */
export function mp3Sound(b: Bytes): Mp3Sound | null {
  const [start, to] = untagged(b);
  let from = start;
  let first = headerAt(b, from);
  // Two frames in a row are a recording; one alone may be two bytes of something else.
  while (!first || (from + first.size < to && !headerAt(b, from + first.size))) {
    from += 1;
    if (from >= to || from - start > SEEK) return null;
    first = headerAt(b, from);
  }
  if (/Xing|Info|VBRI/.test(ascii(b, from, Math.min(first.size, DESCRIBES)))) {
    from += first.size;
    first = headerAt(b, from);
    if (!first) return null;
  }
  let at = from;
  let frames = 0;
  let steady = true;
  for (let h: Header | null = first; h && at + h.size <= to; h = headerAt(b, at)) {
    if (h.kind !== first.kind) break;
    steady &&= h.kbps === first.kbps;
    at += h.size;
    frames += 1;
  }
  return frames ? { bytes: b.subarray(from, at), frames, first, steady } : null;
}

const big = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

/** The tag at the head of the joined file: ID3v2.3, its words in UTF-16 so any name is held. */
function tag(words: Readonly<Record<string, string>>): Bytes {
  const frames = Object.entries(words).flatMap(([id, text]) => {
    const said = [1, 0xff, 0xfe];
    for (let i = 0; i < text.length; i++)
      said.push(text.charCodeAt(i) & 255, text.charCodeAt(i) >> 8);
    return [...id].map((c) => c.charCodeAt(0)).concat(big(said.length), [0, 0], said);
  });
  const n = frames.length;
  const size = [(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127];
  return new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, ...size, ...frames]);
}

/**
 * The frame that says how long the whole is and where each hundredth of it stands, so a player knows
 * its length and seeks in it though its verses were made at several bitrates.
 */
function described(sounds: readonly Mp3Sound[], frames: number, bytes: number): Bytes {
  const { version, rate, mono, kind } = (sounds[0] as Mp3Sound).first;
  const side = version === 1 ? (mono ? 17 : 32) : mono ? 9 : 17;
  const needed = 4 + side + 120;
  const table = KBPS[version === 1 ? 1 : 2];
  const size = (kbps: number) => Math.floor(((samplesOf(version) / 8) * kbps * 1000) / rate);
  const index = table.findIndex((kbps) => kbps > 0 && size(kbps) >= needed);
  const frame = new Uint8Array(size(table[index] ?? 0));
  // The sync and kind with no checksum, then the bitrate, then the channels.
  frame.set([0xff, (kind & 0xfe) | 1, (index << 4) | (((kind >> 8) & 3) << 2), mono ? 0xc0 : 0]);
  const steady = sounds.every((s) => s.steady && s.first.kbps === sounds[0]?.first.kbps);
  const at = 4 + side;
  frame.set(
    [...(steady ? "Info" : "Xing")].map((c) => c.charCodeAt(0)),
    at,
  );
  const total = bytes + frame.length;
  frame.set([...big(7), ...big(frames), ...big(total)], at + 4);
  let sound = 0;
  let before = { frames: 0, bytes: frame.length };
  for (let i = 0; i < 100; i++) {
    const wanted = (frames * i) / 100;
    for (let s = sounds[sound]; s && before.frames + s.frames <= wanted; s = sounds[++sound])
      before = { frames: before.frames + s.frames, bytes: before.bytes + s.bytes.length };
    const s = sounds[sound];
    const into = s ? ((wanted - before.frames) / s.frames) * s.bytes.length : 0;
    frame[at + 16 + i] = Math.min(255, Math.floor(((before.bytes + into) / total) * 256));
  }
  return frame;
}

export interface Joined {
  /** The whole file, in pieces that share the verses' own bytes. */
  parts: Bytes[];
  bytes: number;
  seconds: number;
}

/** What joined sounds have in common, and the bitrate one made to join them is given. */
export interface Mp3Kind {
  rate: number;
  mono: boolean;
  kbps: number;
}

const kindOf = ({ first }: Mp3Sound) => `${first.kind} ${first.mono}`;

/** The bitrate a sound is held at, or for one whose frames vary, the nearest above their average. */
function kbpsOf({ first, frames, bytes, steady }: Mp3Sound): number {
  if (steady) return first.kbps;
  const table = KBPS[first.version === 1 ? 1 : 2];
  const average = (bytes.length * 8 * first.rate) / (frames * samplesOf(first.version) * 1000);
  return table.find((kbps) => kbps >= average) ?? (table[table.length - 1] as number);
}

/**
 * The places of the sounds of another kind than most (their sample rate, or stereo among mono), which
 * a player would stumble at, and the kind to make them; null where all are alike. Most decide, not
 * the first: one opening is often sent for every sura, and is then the odd one.
 */
export function unlikeMost(sounds: readonly Mp3Sound[]): { at: number[]; as: Mp3Kind } | null {
  const held = new Map<string, number>();
  for (const s of sounds) held.set(kindOf(s), (held.get(kindOf(s)) ?? 0) + 1);
  if (held.size < 2) return null;
  const [most] = [...held].reduce((a, b) => (b[1] > a[1] ? b : a));
  const one = sounds.find((s) => kindOf(s) === most) as Mp3Sound;
  return {
    at: sounds.flatMap((s, i) => (kindOf(s) === most ? [] : [i])),
    as: { rate: one.first.rate, mono: one.first.mono, kbps: kbpsOf(one) },
  };
}

/** The sounds as one recording, in their order. They are all of one kind (`unlikeMost`). */
export function joinMp3(
  sounds: readonly Mp3Sound[],
  words: Readonly<Record<string, string>>,
): Joined {
  const lead = sounds[0];
  if (!lead) throw new Error("Nothing to join");
  if (unlikeMost(sounds)) throw new Error("Sounds of several kinds");
  const frames = sounds.reduce((n, s) => n + s.frames, 0);
  const sum = sounds.reduce((n, s) => n + s.bytes.length, 0);
  const parts = [tag(words), described(sounds, frames, sum), ...sounds.map((s) => s.bytes)];
  return {
    parts,
    bytes: parts.reduce((n, p) => n + p.length, 0),
    seconds: (frames * samplesOf(lead.first.version)) / lead.first.rate,
  };
}
