"use client";

import { RecordFacts } from "../../_frame/record-facts";
import { setContact } from "./actions/contacts";
import { type Contact, NAME_FIELD, WAY_FIELDS } from "./fields";
import { Ways } from "./ways";

/**
 * A contact as two facts: the name, and the ways to reach them as pills (`ways.tsx`), both saved
 * through `setContact`. `country` is the community's, whose calling code a phone number takes.
 */
export function ContactFacts({
  contact,
  country,
}: {
  contact: Contact;
  country?: string | null | undefined;
}) {
  const save = (key: string, next: string) => setContact(contact.id, key, next);
  return (
    <RecordFacts
      label="Contact"
      fields={[NAME_FIELD, { key: "reach", label: "Reach", value: () => "", scrolls: true }]}
      record={contact}
      editable
      save={save}
      custom={{ reach: <Ways record={contact} ways={WAY_FIELDS} save={save} country={country} /> }}
    />
  );
}
