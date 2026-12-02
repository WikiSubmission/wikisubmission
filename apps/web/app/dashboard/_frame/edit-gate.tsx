import "server-only";

import { atLeast } from "@ws/db";
import type { ReactNode } from "react";
import { getViewer } from "../../../lib/auth/server";
import { communityAreas } from "../../../lib/communities";
import {
  CONCERNS,
  type Concern,
  memberMay,
  scopesOf,
  scopeTitle,
} from "../../../lib/dashboard/contributions";
import { mayContribute, viewerRequests } from "../../../lib/dashboard/contributions-server";
import { AskToEdit, GateMark } from "./ask-to-edit";
import { EditAccessProvider } from "./edit-access";

/**
 * A part of the dashboard that edits one concern, or one area or language of it: its controls
 * edit where the viewer may (`mayContribute`), and stand read only where they may not, with the
 * way to ask (`AskToEdit`) at the trail's end; the innermost gate on a page speaks for it there.
 * `scope` names the area or language of a record; left out on a list of many, a grant that adds
 * to the list lets its controls edit and the database decides each record. `record` names the
 * record itself as a scope (`community:tucson`, with `recordTitle` its name), which a grant of
 * that one record also edits, and which a member asks for where the concern opens it to members;
 * a contributor asks for the area or the language, as before. A list that asks a scope at a
 * time on its own rows or headings (`RequestEdit`) sets `asksInList`, and the trail then says the
 * access without a Request to edit of its own.
 */
export async function EditGate({
  concern,
  scope,
  record,
  recordTitle,
  asksInList = false,
  children,
}: {
  concern: Concern;
  scope?: string;
  record?: string | undefined;
  recordTitle?: string | undefined;
  asksInList?: boolean;
  children: ReactNode;
}) {
  const [viewer, editable, requests, areas] = await Promise.all([
    getViewer(),
    mayContribute(concern, scope, record),
    viewerRequests(),
    communityAreas(),
  ]);
  const contributor = viewer !== null && atLeast(viewer.role, "contributor");
  const member =
    viewer !== null && !contributor && record !== undefined && memberMay(concern, record);
  const asks = !editable && !asksInList && (contributor || member);
  const asked = requests.some(
    (r) =>
      r.concern === concern &&
      (r.scope === "" ||
        (record !== undefined && r.scope === record) ||
        (contributor && (scope === undefined || r.scope === scope))),
  );
  // What this part is, for the trail's eye: the record, else the area or language; a list none.
  const part = recordTitle ?? (scope ? scopeTitle(concern, scope, areas) : undefined);
  return (
    <EditAccessProvider editable={editable}>
      {asks ? (
        <AskToEdit
          concern={concern}
          scope={member ? record : (scope ?? (CONCERNS[concern].scopes ? undefined : ""))}
          scopes={!member && scope === undefined ? scopesOf(concern, areas) : []}
          covering={member ? recordTitle : undefined}
          part={part}
          asked={asked}
          areas={areas}
        />
      ) : (
        <GateMark concern={concern} part={part} readOnly={!editable} />
      )}
      {children}
    </EditAccessProvider>
  );
}
