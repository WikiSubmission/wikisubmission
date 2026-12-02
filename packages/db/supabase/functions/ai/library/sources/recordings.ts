// Dr. Khalifa's recordings as a source: a document per video, cut from its transcript.

import { seconds, speechWindows, stamp } from "../text.ts";
import { type Reader, rows } from "./common.ts";

/**
 * Dr. Khalifa's recordings: a document per video, cut into overlapping minutes of transcript. The
 * transcripts are machine-made, so only their speech is kept, and a passage that spans music or
 * a stuck loop carries a lower quality.
 */
export const recordings: Reader = async function* (db) {
  type Segment = {
    id: number;
    category: string;
    title: string;
    transcript: string;
    youtube_id: string;
    start_timestamp: string;
  };
  const byVideo = new Map<string, Segment[]>();
  for await (const s of rows<Segment>(
    db,
    "media",
    "id,category,title,transcript,youtube_id,start_timestamp",
    "id",
  )) {
    const list = byVideo.get(s.youtube_id) ?? [];
    list.push(s);
    byVideo.set(s.youtube_id, list);
  }
  for (const [id, segments] of byVideo) {
    const first = segments[0];
    if (!first) continue;
    const url = `https://www.youtube.com/watch?v=${id}`;
    yield {
      key: id,
      title: first.title,
      url,
      meta: { category: first.category, youtube_id: id },
      material: () =>
        Promise.resolve(
          segments
            .map((s) => ({
              body: s.transcript,
              location_kind: "time" as const,
              start_seconds: seconds(s.start_timestamp) ?? 0,
            }))
            .sort((a, b) => a.start_seconds - b.start_seconds),
        ),
      passages: () =>
        Promise.resolve(
          speechWindows(
            segments.map((s) => ({ text: s.transcript, at: seconds(s.start_timestamp) ?? 0 })),
          ).map((w) => ({
            body: w.text,
            locator: stamp(w.at ?? 0),
            meta: { start: w.at ?? 0, url: `${url}&t=${w.at ?? 0}s` },
            context: first.title,
            ...(w.quality < 1 ? { quality: w.quality } : {}),
          })),
        ),
    };
  }
};
