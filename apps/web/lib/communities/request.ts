import { site } from "@ws/site";
import type { Contact } from "./index";

/** What a request to join a group says, written for the reader to send as their own. */
export const requestWords = (group: string) =>
  `Hello, I found ${group} on WikiSubmission and would like to join.`;

/**
 * Where a request to join a group by invite goes: a message to the first of its people who can
 * take one, the words already written, by WhatsApp for a WhatsApp group and by text otherwise,
 * then by email, then on Instagram, where a message cannot be written ahead. A Discord name has
 * no address to open. With none of them, the request comes to us.
 */
export function requestHref(
  group: { name: string; platform: string },
  contacts: readonly Pick<Contact, "phone" | "email" | "instagram">[],
): string {
  const words = encodeURIComponent(requestWords(group.name));
  const phone = contacts.find((t) => t.phone)?.phone;
  if (phone) {
    const digits = phone.replace(/[^\d]/g, "");
    return group.platform === "whatsapp"
      ? `https://wa.me/${digits}?text=${words}`
      : `sms:${phone.replace(/[^+\d]/g, "")}?&body=${words}`;
  }
  const subject = encodeURIComponent(`Joining ${group.name}`);
  const email = contacts.find((t) => t.email)?.email;
  if (email) return `mailto:${email}?subject=${subject}&body=${words}`;
  const instagram = contacts.find((t) => t.instagram)?.instagram;
  if (instagram) return `https://ig.me/m/${instagram.replace(/^@/, "")}`;
  return `mailto:${site.contact}?subject=${subject}&body=${words}`;
}
