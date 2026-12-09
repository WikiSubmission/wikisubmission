import { atLeast } from "@ws/db";
import { NOT_SAVED, NOT_SAVED_SHORT } from "../../../content/errors";
import { asAppToken, authClient, authDown, bearerToken, getViewer } from "../../../lib/auth/server";
import { opens, toolById } from "../../../lib/dashboard/tools";
import { readJson } from "../../../lib/json-body";
import {
  addCommunity,
  setCommunity,
} from "../../dashboard/contributor/communities/actions/community";
import {
  addContact,
  linkContact,
  reorderContacts,
  setContact,
  unlinkContact,
} from "../../dashboard/contributor/communities/actions/contacts";
import {
  addLocation,
  linkLocation,
  setLocation,
  suggestAddresses,
  unlinkLocation,
} from "../../dashboard/contributor/communities/actions/locations";
import {
  addMeetup,
  removeMeetup,
  reorderMeetups,
  setMeetup,
  setMeetupPlace,
  setMeetupTags,
  setMeetupTime,
  setMeetupWhen,
} from "../../dashboard/contributor/communities/actions/meetups";
import {
  addOnline,
  addOnlineContact,
  linkOnlineContact,
  reorderOnline,
  setOnline,
  unlinkOnlineContact,
} from "../../dashboard/contributor/communities/actions/online";
import { answered, asCall } from "./answer";

export const dynamic = "force-dynamic";

/** A gathering's notes are the longest thing sent; this is several times their bound. */
const MAX_BODY_BYTES = 32 * 1024;

/**
 * The dashboard's actions the app may call, by name. Each checks what it is sent and asks the
 * viewer's role itself, and the database asks the grant at the write, so this list only says
 * which exist for the app: a contributor's or a keeper's work on the communities. What needs a developer or an
 * admin (removing a community, a contact or a place, the disclaimer) stays on the site.
 */
const SIGN_IN = "Sign in to contribute.";

const ACTIONS: Record<string, (...args: never[]) => Promise<unknown>> = {
  addCommunity,
  setCommunity,
  addMeetup,
  setMeetup,
  setMeetupWhen,
  setMeetupTime,
  setMeetupTags,
  setMeetupPlace,
  reorderMeetups,
  removeMeetup,
  addContact,
  setContact,
  linkContact,
  unlinkContact,
  reorderContacts,
  addLocation,
  setLocation,
  linkLocation,
  unlinkLocation,
  suggestAddresses,
  addOnline,
  setOnline,
  addOnlineContact,
  linkOnlineContact,
  unlinkOnlineContact,
  reorderOnline,
};

/**
 * A contributor's edit from the app: `{ "action", "args" }` with the access token in the
 * Authorization header, run by the same action the dashboard's page calls, so the checks, the
 * address lookup and the site's refresh are the dashboard's own. Answers 200 with `{}` for a
 * save, `{ "id" }` for a new record or `{ "value" }` for a read; 400 with `{ "error" }` in the
 * dashboard's words; 401 where the token is missing or not accepted, so the app signs in again;
 * 503 where Auth did not answer, so the app keeps its session and says to try again; 403 for
 * someone neither a contributor nor keeping a community; 404 for an action the app is not given.
 */
export async function POST(request: Request): Promise<Response> {
  const token = bearerToken(request);
  if (!token) return Response.json({ error: SIGN_IN }, { status: 401 });
  const read = await readJson(request, MAX_BODY_BYTES);
  if ("error" in read) return Response.json({ error: read.error }, { status: read.status });
  // The token is honored for this call alone: the viewer and the action both run within it.
  return asAppToken(token, async () => {
    const viewer = await getViewer();
    if (!viewer) {
      // No viewer is a token Auth refused or an Auth that did not answer; only the first means
      // signing in again, so Auth is asked once more to tell them apart.
      const { data, error } = await (await authClient()).auth.getUser(token);
      if (data.user || authDown(error)) return Response.json({ error: NOT_SAVED }, { status: 503 });
      return Response.json({ error: SIGN_IN }, { status: 401 });
    }
    // A contributor, or a member keeping a community by a grant; each action asks its own gate,
    // and the database the grant, at the write.
    if (!atLeast(viewer.role, "contributor") && !opens(viewer, toolById("physical")))
      return Response.json({ error: "Request to edit first." }, { status: 403 });
    const call = asCall(read.value);
    if (!call) return Response.json({ error: NOT_SAVED_SHORT }, { status: 400 });
    const action = Object.hasOwn(ACTIONS, call.action) ? ACTIONS[call.action] : undefined;
    if (!action) return Response.json({ error: NOT_SAVED_SHORT }, { status: 404 });
    try {
      const { status, body } = answered(await action(...(call.args as never[])));
      return Response.json(body, { status, headers: { "cache-control": "no-store" } });
    } catch (error) {
      console.error("contribute:", call.action, error);
      return Response.json({ error: NOT_SAVED_SHORT }, { status: 500 });
    }
  });
}
