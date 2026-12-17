import "server-only";

import { BrandGlyph } from "@ws/ui";
import { AddRecord } from "../../../_frame/add-record";
import { addOnline } from "../actions/online";
import { PLATFORMS } from "../fields";
import { communities, onlineCommunities } from "../reads";
import { SortedOnline } from "./sorted-online";

/** The groups online, read once; the table sorts them in place. One is added by name. */
export async function OnlineTable() {
  const [rows, places] = await Promise.all([onlineCommunities(), communities()]);
  const names = Object.fromEntries(places.map((c) => [c.id, c.name]));
  const add = (
    <AddRecord
      primary
      label="Add online group"
      field="Name"
      note="Enter the group name and choose a platform. You can add contact details next."
      placeholder="Submitters Discord"
      choice={{
        label: "Platform",
        initial: "discord",
        options: PLATFORMS.map((p) => ({
          value: p.value,
          label: p.label,
          leading: <BrandGlyph brand={p.value} size="text" />,
        })),
      }}
      add={addOnline}
    />
  );
  return <SortedOnline rows={rows} names={names} add={add} />;
}
