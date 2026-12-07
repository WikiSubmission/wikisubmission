/**
 * What a person may edit beyond their role is their permissions, on the site and in the app: the
 * page that lists them, the queue of requests for one, and the steps on record. A role says what
 * someone opens; a permission says what they change: a person edits what a permission covers and
 * manages a community they hold ("Request to manage", "Manages Tucson"). The database keeps its own names for the same things
 * (contribution grants, requests and events).
 */
export const PERMISSIONS = {
  title: "Permissions",
  requests: "Permission requests",
  history: "Permission history",
  give: "Give permission",
  remove: "Remove",
  /** The verbs of a held permission: a community is managed, anything else is edited. */
  manages: "Manages",
  edits: "Edits",
  /** What a developer and above edit, by role alone. */
  everything: "Edits everything",
  /** A contributor who holds no permission yet: they read the dashboard and change nothing. */
  none: "No permissions yet.",
  /** What a request asks for, in the same verbs: a community to manage, anything else to edit. */
  verb: (manages: boolean) => (manages ? "manage" : "edit"),
} as const;

/**
 * The placeholder of every note written to a person beside a decision about their access: asking
 * for a permission, declining it, removing it, answering a suggestion. One phrase, so the field
 * reads the same wherever a note is optional.
 */
export const NOTE_PLACEHOLDER = "Note (optional)";

/**
 * The words of asking for a permission, wherever it is asked: a dashboard page's trail, an
 * area's heading, a language's row, and a community's page, whose button says Request to manage
 * (`COMMUNITY_HELP.manage`). The app says the same.
 */
export const EDIT_REQUEST = {
  /** The button, and the card's title. */
  action: "Request to edit",
  /** Once asked, until a developer decides. */
  sent: "Requested",
  /** The card's button. */
  save: "Request",
  placeholder: NOTE_PLACEHOLDER,
  failed: "Not requested.",
} as const;

/**
 * The sign-in page's line where a link says why it sent someone there (`signInHref`), with what
 * it is about as a reader knows it ("Tucson"), as the app's sign-in sheet says it.
 */
export const SIGN_IN_FOR = {
  manage: (what: string) => `Sign in to request to manage ${what}.`,
  suggest: (what: string) => `Sign in to suggest a change to ${what}.`,
  community: (what: string) => `Sign in to set ${what} as your community.`,
} as const;
