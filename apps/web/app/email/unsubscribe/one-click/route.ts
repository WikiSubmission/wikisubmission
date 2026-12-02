import { unsubscribe } from "../actions";

/**
 * The address in an email's List-Unsubscribe header: a mail client posts here when its reader
 * presses Unsubscribe beside the sender (RFC 8058), with the token in the address. A link done or
 * one the database does not know answers 200, so a mail client neither retries nor shows an error
 * for a link already used; one the database could not take answers 503, which a mail client tries
 * again, so a reader is never told they are unsubscribed while their emails go on.
 */
/**
 * A mail client without the one-click post opens the address instead. Opening changes nothing,
 * since a mail scanner opens links too: it leads to the switches, where the reader chooses.
 */
export function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const to = token ? `/email/preferences?token=${encodeURIComponent(token)}` : "/email/preferences";
  return new Response(null, { status: 303, headers: { location: to } });
}

export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const result = await unsubscribe(token);
  if (result === "failed")
    return new Response(null, { status: 503, headers: { "retry-after": "300" } });
  return new Response(null, { status: 200 });
}
