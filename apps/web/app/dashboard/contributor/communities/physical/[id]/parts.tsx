"use client";

import { useState } from "react";
import type { Area } from "../../../../../../lib/communities/areas";
import { aliasesOf } from "../../../../../../lib/communities/labels";
import { scheduleWords, times } from "../../../../../../lib/communities/time";
import { LiveSwitch } from "../../../../_frame/live-switch";
import { RecordFacts } from "../../../../_frame/record-facts";
import { setCommunity, setDisclaimer } from "../../actions/community";
import { setLocation } from "../../actions/locations";
import {
  setMeetup,
  setMeetupPlace,
  setMeetupTags,
  setMeetupTime,
  setMeetupWhen,
  type WhereDraft,
} from "../../actions/meetups";
import {
  CHOOSE_WHERE,
  COMMUNITY_FIELDS,
  type Community,
  LOCATION_FIELDS,
  LOCATION_WAYS,
  type Location,
  MEETUP_FIELDS,
  type Meetup,
  type TimeDraft,
  timeOf,
  timePatch,
  type Vicinity,
  type WhenDraft,
  whenOf,
  whenPatch,
} from "../../fields";
import { Ways } from "../../ways";
import {
  DialogFact,
  matching,
  TagsField,
  TimeFields,
  WhenFields,
  WhereField,
  whereReady,
} from "./gathering-fields";
import { IdFact } from "./id-fact";
import { VicinityFact } from "./vicinity-fact";

/**
 * A community's facts, with Public and Disclaimer as the last rows, below ID: whether the site
 * shows it, and whether its page says the listing is its organizers', each a switch at the row's
 * trailing end. Disclaimer is an admin's to turn (`vouches`), since off says WikiSubmission
 * stands behind the listing; others see it as it stands. The areas of the world are the rows,
 * handed in as the Area fact's choices.
 */
export function CommunityFacts({
  community,
  vouches,
  areas,
  vicinities,
  renames,
}: {
  community: Community;
  vouches: boolean;
  /** Whether the viewer may change the community's id: a developer and above. */
  renames: boolean;
  areas: readonly Area[];
  /** The vicinities in use, offered where the community's own is set. */
  vicinities: readonly Vicinity[];
}) {
  const choices = [
    { value: "", label: "Elsewhere" },
    ...areas.map((a) => ({ value: a.id, label: a.title })),
  ];
  const fields = COMMUNITY_FIELDS.map((f) =>
    f.key === "area"
      ? {
          ...f,
          shown: (c: Community) =>
            choices.find((o) => o.value === c.area)?.label ?? c.area ?? "Elsewhere",
          edit: { field: { kind: "choice" as const, options: choices } },
        }
      : f,
  );
  return (
    <RecordFacts
      label="Community"
      fields={[
        // The vicinity stands under the area, the wider place and then the nearer one.
        ...fields.flatMap((f) => (f.key === "area" ? [f, VICINITY_FIELD] : [f])),
        LIVE_FIELD,
        DISCLAIMER_FIELD,
      ]}
      record={community}
      editable
      save={(key, next) => setCommunity(community.id, key, next)}
      custom={{
        id: <IdFact id={community.id} aliases={aliasesOf(community)} canChange={renames} />,
        vicinity: (
          <VicinityFact
            community={community.id}
            vicinity={vicinities.find((v) => v.id === community.vicinity) ?? null}
            every={vicinities}
          />
        ),
        published: (
          <LiveSwitch
            label="Public"
            value={community.published}
            editable
            save={(next) => setCommunity(community.id, "published", String(next))}
          />
        ),
        disclaimer: (
          <LiveSwitch
            label="Disclaimer"
            value={community.disclaimer}
            editable={vouches}
            save={(next) => setDisclaimer("physical", community.id, next)}
          />
        ),
      }}
    />
  );
}

/** The vicinity's row, drawn by `VicinityFact`. */
const VICINITY_FIELD = { key: "vicinity", label: "Vicinity", value: () => "" };

/** The Public row, which the custom switch draws. */
const LIVE_FIELD = {
  key: "published",
  label: "Public",
  value: (r: { published: boolean }) => (r.published ? "Yes" : "No"),
};

/** The Disclaimer row, which the custom switch draws. */
const DISCLAIMER_FIELD = {
  key: "disclaimer",
  label: "Disclaimer",
  value: (r: { disclaimer: boolean }) => (r.disclaimer ? "On" : "Off"),
};

/**
 * One gathering's facts: its name (the names other gatherings use offered as it is typed), when
 * it falls (the repeat and what it needs, in one dialog), its time (a start and an end on the
 * clock, or a start by the sun, in one dialog), where (one of the community's locations, or a
 * new address), the link to join where it meets online, its tags as chips, and its notes.
 */
export function MeetupFacts({
  community,
  meetup: m,
  locations,
  names,
  tags: known,
}: {
  community: string;
  meetup: Meetup;
  locations: Array<{ id: string; name: string }>;
  /** The names gatherings already use, most used first. */
  names: readonly string[];
  /** The tags gatherings already use, most used first. */
  tags: readonly string[];
}) {
  const [when, setWhen] = useState<WhenDraft>(whenOf(m));
  const [time, setTime] = useState<TimeDraft>(timeOf(m));
  const [where, setWhere] = useState<WhereDraft>({ value: "", shown: "" });
  const [tags, setTags] = useState<string[]>(m.tags);
  const here = locations.find((l) => l.id === m.location_id);
  const saved = JSON.stringify(whenPatch(whenOf(m)));
  const savedTime = JSON.stringify(timePatch(timeOf(m)));
  const fields = MEETUP_FIELDS.map((f) =>
    f.key === "name" && f.edit
      ? {
          ...f,
          edit: {
            ...f.edit,
            field: {
              kind: "suggest" as const,
              placeholder: "Friday prayer, Study circle",
              suggest: async (q: string) => matching(names, q).map((n) => ({ value: n, label: n })),
            },
          },
        }
      : f,
  );
  const field = (key: string) => fields.filter((f) => f.key === key);
  const row = (key: string, label: string) => ({ key, label, value: () => "" });
  return (
    <RecordFacts
      label="Gathering"
      fields={[
        ...field("name"),
        row("when", "When"),
        row("time", "Time"),
        row("where", "Where"),
        ...field("url"),
        row("tags", "Tags"),
        ...field("notes"),
      ]}
      record={m}
      editable
      save={(key, next) => setMeetup(m.id, community, key, next)}
      custom={{
        when: (
          <DialogFact
            label="When"
            shown={scheduleWords(m)}
            begin={() => setWhen(whenOf(m))}
            canSave={!("error" in whenPatch(when)) && JSON.stringify(whenPatch(when)) !== saved}
            save={() => setMeetupWhen(m.id, community, when)}
          >
            {(busy) => <WhenFields value={when} onChange={setWhen} disabled={busy} />}
          </DialogFact>
        ),
        time: (
          <DialogFact
            label="Time"
            shown={times(m)}
            begin={() => setTime(timeOf(m))}
            canSave={!("error" in timePatch(time)) && JSON.stringify(timePatch(time)) !== savedTime}
            save={() => setMeetupTime(m.id, community, time)}
          >
            {(busy) => <TimeFields value={time} onChange={setTime} disabled={busy} />}
          </DialogFact>
        ),
        where: (
          <DialogFact
            label="Where"
            shown={here?.name ?? ""}
            begin={() =>
              setWhere(here ? { value: here.id, shown: here.name } : { value: "", shown: "" })
            }
            canSave={where.value !== (here?.id ?? "") || (!here && Boolean(where.shown.trim()))}
            // Words typed and left are refused on save, the reason in the dialog.
            save={() =>
              whereReady(where, locations)
                ? setMeetupPlace(m.id, community, where)
                : Promise.resolve(CHOOSE_WHERE)
            }
          >
            {(busy) => (
              <WhereField value={where} onChange={setWhere} locations={locations} disabled={busy} />
            )}
          </DialogFact>
        ),
        tags: (
          <DialogFact
            label="Tags"
            shown={m.tags.join(", ")}
            begin={() => setTags(m.tags)}
            canSave={tags.join("\n") !== m.tags.join("\n")}
            save={() => setMeetupTags(m.id, community, tags)}
          >
            {(busy) => <TagsField tags={tags} onChange={setTags} known={known} disabled={busy} />}
          </DialogFact>
        ),
      }}
    />
  );
}

/**
 * A location's facts, then the ways to reach the place as pills, as a contact's are: its site, a
 * number, an email and its Instagram. `country` is the
 * community's, whose calling code a number takes.
 */
export function LocationFacts({
  location,
  country,
}: {
  location: Location;
  country?: string | null | undefined;
}) {
  const save = (key: string, next: string) => setLocation(location.id, key, next);
  return (
    <RecordFacts
      label="Location"
      fields={[
        ...LOCATION_FIELDS,
        { key: "reach", label: "Reach", value: () => "", scrolls: true },
      ]}
      record={location}
      editable
      save={save}
      custom={{
        reach: <Ways record={location} ways={LOCATION_WAYS} save={save} country={country} />,
      }}
    />
  );
}
