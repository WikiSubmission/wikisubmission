// How loud a recording is from start to end, read from an mp3's own frame headers, so it can be drawn
// as it sounds without being decoded: the service draws a take as it is made, and the dashboard a
// recording someone added.

const KBPS = [
  [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
] as const;
const RATE = [44100, 48000, 32000] as const;

/**
 * The loudness of an mp3 in at most `steps` even steps, 0 to 100 with the loudest at 100, or none
 * where it is not an mp3. Each frame says the gain its samples are scaled by, which follows how loud
 * it is closely enough to draw.
 */
export function loudnessOf(file: Uint8Array, steps = 160): number[] {
  const bits = (at: number, count: number) => {
    let value = 0;
    for (let i = at; i < at + count; i++)
      value = (value << 1) | (((file[i >> 3] ?? 0) >> (7 - (i & 7))) & 1);
    return value;
  };
  const byte = (i: number) => file[i] ?? 0;
  // An ID3 tag leads many files, its length in four bytes of seven bits.
  let at =
    byte(0) === 0x49 && byte(1) === 0x44 && byte(2) === 0x33
      ? 10 + ((byte(6) << 21) | (byte(7) << 14) | (byte(8) << 7) | byte(9))
      : 0;
  const frames: number[] = [];
  while (at + 4 <= file.length) {
    const version = (byte(at + 1) >> 3) & 3;
    const kbps = KBPS[version === 3 ? 0 : 1][byte(at + 2) >> 4];
    const rate = RATE[(byte(at + 2) >> 2) & 3];
    const frame = byte(at) === 0xff && byte(at + 1) >> 5 === 7 && ((byte(at + 1) >> 1) & 3) === 1;
    if (!frame || version === 1 || !kbps || !rate) {
      at++;
      continue;
    }
    const first = version === 3;
    const hertz = first ? rate : version === 2 ? rate / 2 : rate / 4;
    const mono = byte(at + 3) >> 6 === 3;
    const head = (at + 4 + (byte(at + 1) & 1 ? 0 : 2)) * 8;
    const channels = mono ? 1 : 2;
    const start = head + (first ? (mono ? 18 : 20) : mono ? 9 : 10);
    const grain = first ? 59 : 63;
    let sum = 0;
    const parts = (first ? 2 : 1) * channels;
    for (let i = 0; i < parts; i++) {
      const block = start + i * grain;
      // A part with no bits is silence, whatever gain it names.
      if (bits(block, 12)) sum += 2 ** ((bits(block + 21, 8) - 210) / 4);
    }
    frames.push(sum / parts);
    at += Math.floor(((first ? 144 : 72) * kbps * 1000) / hertz) + ((byte(at + 2) >> 1) & 1);
  }
  if (frames.length < 2) return [];
  const count = Math.min(steps, frames.length);
  const heard = Array.from({ length: count }, (_, i) => {
    const from = Math.floor((i * frames.length) / count);
    const to = Math.max(from + 1, Math.floor(((i + 1) * frames.length) / count));
    return frames.slice(from, to).reduce((a, b) => a + b, 0) / (to - from);
  });
  // One click of a peak would flatten the rest, so the loudest twentieth all stand at the top.
  const top = [...heard].sort((a, b) => a - b)[Math.floor(count * 0.95)] || Math.max(...heard);
  return heard.map((h) => (top ? Math.round(Math.min(1, h / top) ** 0.7 * 100) : 0));
}
