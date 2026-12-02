// A degraded path said as the request line is (ai/handler.ts): one line of JSON a log reader
// shows by its `message` and filters by its `level`, with the path's name as `event` so every
// warning of one kind is found by one word.

/** Logs that `event` went wrong and the service carried on, with what the failure said. */
export function warn(event: string, detail?: unknown): void {
  const said =
    detail instanceof Error ? detail.message : detail === undefined ? "" : String(detail);
  console.warn(
    JSON.stringify({ message: said ? `${event}: ${said}` : event, level: "warn", event }),
  );
}
