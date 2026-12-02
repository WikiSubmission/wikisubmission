/**
 * Why an announcement's email cannot go to its audience, as the composer and the publish both say
 * it: guests have no inbox, and an inbox has no app version to narrow.
 */
export const NO_INBOX = {
  guests: "Guests have no inbox.",
  versions: "An inbox has no app version. Send the email on its own.",
} as const;
