/**
 * What a dashboard action answered, as the route says it to the app. The actions speak the
 * dashboard's dialect: a refusal is a string or `{ error }`, a save is null, a new record is the
 * address of its page, which ends in its id. The app is told a refusal in the same words with
 * 400, a save as `{}`, a new record as `{ "id" }`, and anything else (a list of suggestions, a
 * yes or no) as `{ "value" }`.
 */
export function answered(result: unknown): { status: 200 | 400; body: Record<string, unknown> } {
  if (result === null || result === undefined) return { status: 200, body: {} };
  if (typeof result === "string") return { status: 400, body: { error: result } };
  if (typeof result === "object" && !Array.isArray(result)) {
    const r = result as Record<string, unknown>;
    if (typeof r.error === "string") return { status: 400, body: { error: r.error } };
    if (typeof r.href === "string") {
      const last = r.href.split("/").filter(Boolean).pop() ?? "";
      return { status: 200, body: { id: decodeURIComponent(last) } };
    }
  }
  return { status: 200, body: { value: result } };
}

/** A call as the app sends it, `{ "action", "args" }`, or null where the body is not one. */
export function asCall(body: unknown): { action: string; args: unknown[] } | null {
  if (!body || typeof body !== "object") return null;
  const { action, args } = body as { action?: unknown; args?: unknown };
  if (typeof action !== "string" || !Array.isArray(args) || args.length > MAX_ARGS) return null;
  return { action, args };
}

/** No action takes more. */
const MAX_ARGS = 4;
