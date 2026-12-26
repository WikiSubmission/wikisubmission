import "server-only";

import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ffmpeg } from "../previews";
import { type Mp3Kind, type Mp3Sound, mp3Sound } from "./mp3";

/**
 * One file's sound at another sample rate or number of channels, so it joins with the rest. Only what
 * is joined is made again: the file it came from stays as it was sent.
 */
export async function convertMp3(sound: Mp3Sound, to: Mp3Kind): Promise<Mp3Sound> {
  const dir = await mkdtemp(join(tmpdir(), "ws-verse-"));
  try {
    const [from, made] = [join(dir, "from.mp3"), join(dir, "made.mp3")];
    await writeFile(from, sound.bytes);
    await ffmpeg([
      ...["-f", "mp3", "-i", from, "-map", "0:a:0", "-map_metadata", "-1"],
      ...["-c:a", "libmp3lame", "-b:a", `${to.kbps}k`, "-ar", String(to.rate)],
      ...["-ac", to.mono ? "1" : "2", "-write_xing", "0", "-id3v2_version", "0", made],
    ]);
    const converted = mp3Sound(new Uint8Array(await readFile(made)));
    if (!converted) throw new Error("Nothing came of the conversion");
    return converted;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
