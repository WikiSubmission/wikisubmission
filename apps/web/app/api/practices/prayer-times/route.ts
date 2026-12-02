import { prayerSchedule } from "@ws/practices";
import { readJson } from "../../../../lib/json-body.ts";

const MAX_BODY_BYTES = 2048;
const HEADERS = { "Cache-Control": "no-store" };

/** Coordinates belong in the body, rather than an address copied into access logs. */
export async function POST(request: Request): Promise<Response> {
  if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json")
    return Response.json({ error: "Send a JSON request." }, { status: 415, headers: HEADERS });
  const read = await readJson(request, MAX_BODY_BYTES);
  if ("error" in read)
    return Response.json({ error: read.error }, { status: read.status, headers: HEADERS });
  if (read.value === null)
    return Response.json({ error: "Send valid JSON." }, { status: 400, headers: HEADERS });
  try {
    return Response.json(prayerSchedule(read.value), { headers: HEADERS });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Check the schedule request." },
      { status: 400, headers: HEADERS },
    );
  }
}
