"use client";

import { Table, TableRow, VStack } from "@ws/ui";
import { RecordFacts } from "../../../../../_frame/record-facts";
import { Group } from "../../../../../_frame/tab-page";
import { saveVicinity } from "../../../actions/vicinities";
import { VICINITY_FIELDS, type Vicinity } from "../../../fields";
import { communityHref } from "../../../links";
import { CommunityImage } from "../../[id]/community-image";

/**
 * A vicinity's sheet: its name, its own picture (the tile takes the first of its communities'
 * pictures while it has none), and its communities, each a row opening its own sheet.
 */
export function VicinitySheet({
  vicinity,
  members,
}: {
  vicinity: Vicinity;
  members: ReadonlyArray<{ id: string; name: string; image: string }>;
}) {
  const borrowed = members.find((c) => c.image);
  return (
    <VStack spacing="lg">
      <RecordFacts
        label="Vicinity"
        fields={VICINITY_FIELDS}
        record={vicinity}
        editable
        save={(key, next) => saveVicinity(vicinity.id, key, next)}
      />
      <Group id="vicinity-picture" title="Picture">
        <CommunityImage
          id={`vicinity-${vicinity.id}`}
          name={vicinity.title}
          url={vicinity.image_url}
          save={(next) => saveVicinity(vicinity.id, "image_url", next)}
          note={
            borrowed
              ? `A picture's address; the vicinity's tile takes it in place of ${borrowed.name}'s.`
              : "A picture's address; it becomes the backdrop of the vicinity's tile."
          }
        />
      </Group>
      <Group id="vicinity-communities" title="Communities">
        <Table label="Communities" columns={[{ key: "name", header: "Name" }]}>
          {members.map((c) => (
            <TableRow key={c.id} href={communityHref(c.id)} cells={{ name: c.name }} />
          ))}
        </Table>
      </Group>
    </VStack>
  );
}
