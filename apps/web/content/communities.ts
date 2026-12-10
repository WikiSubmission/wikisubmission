/**
 * The communities pages' footnote (`CommunitiesNotice`): what the site says of the places and
 * groups it lists, then the way to write to us. On a directory (every community, the groups
 * online, an area) it speaks of them all; on a listing's own page, of that one, and only while its
 * disclaimer is on (`disclaimer`, which an admin turns off for one WikiSubmission vouches for). The
 * app says it in the same words (`CommunitiesNotice` in `CommunitiesHome`).
 */
export const COMMUNITIES_NOTICE = {
  directory:
    "A directory, not an endorsement. Communities and groups are listed as their organizers give them. WikiSubmission does not represent them or answer for what they say or do. Verify for yourself",
  listing:
    "Listed as its organizers give it, not endorsed. WikiSubmission does not represent it or answer for what it says or does. Verify for yourself",
} as const;

/** The verse the notice rests on: accept nothing without verifying it for yourself. */
export const COMMUNITIES_NOTICE_VERSE = { chapter: 17, verse: 36 } as const;

/**
 * How a community comes to be listed, and the way to us, after the notice: any community's own
 * members list and manage it once we grant them access, under the one standard every listing is
 * held to. `standard` is the link to that page (`site.listings`), `write` the link to write.
 */
export const COMMUNITIES_WRITE = {
  listed: "Any community can be listed here by its own members, under the",
  standard: "listing standard",
  write: "Write to us",
  after: "to add or manage one, or to be put in touch.",
} as const;

/**
 * What the communities are, in one line: the home's section under its title, and the opening of
 * the communities pages' lede and description. Said of every community, so it names no day: one
 * with no gathering listed is still a community.
 */
export const COMMUNITIES_LINE =
  "Submitters gather in cities around the world and in groups online.";

/** The communities pages' lede (every community, the groups online), after the line. */
export const COMMUNITIES_LEDE = `${COMMUNITIES_LINE} Find the people near you, or the room where you already are.`;

/** The communities directory's description, after the line. */
export const COMMUNITIES_DESCRIPTION = `${COMMUNITIES_LINE} Find the people near you, and the rooms you can join today.`;

/**
 * A community's page with no gathering and no one to reach, as the app says it (`CommunityPage`):
 * none is listed yet, and the way to us, who put the reader in touch. The address is the link and
 * is shown as text, so a reader with no mail app can still copy it; the mail's subject names the
 * community, so the request says where it is from.
 */
/**
 * A community that lists a place but no gathering yet: the place is the section, under this title,
 * and a quiet line beneath says no times are listed and where to ask; no line where every place
 * is given as its area, whose own note already says where.
 */
export const PLACE_ONLY = {
  title: "Where we gather",
  people: "No times are listed yet. Reach out to the people below for this week's gathering.",
  lead: "No times are listed yet. Ask the place when it meets, or write to us at",
  after: ".",
} as const;

/**
 * Under a place given only as its area, a city or a postal code (`approximate`), so the address
 * is not read as the door: where to ask for the exact one.
 */
export const AREA_ONLY = {
  people: "The general area. Ask the people below for the exact address.",
  lead: "The general area. Write to us at",
  after: "for the exact address.",
} as const;

/** The prayer times on a community's page, its clock now first. */
export const COMMUNITY_PRAYERS = {
  title: "Prayer times",
  label: "Prayer times here today",
  now: "Now",
} as const;

export const NO_GATHERING = {
  lead: "No gathering is listed yet. Write to us at",
  after: "and we will put you in touch.",
  subject: (city: string) => `Put me in touch with the community in ${city}`,
} as const;

/**
 * The words of choosing one's community, wherever it is chosen (the communities' page, Physical
 * in the dashboard, Practices), as the app says them (`CommunityWords`, `CommunityStep`).
 */
/**
 * A community's own action on its page, as the app's bar has it: Edit for someone who keeps it,
 * else Request to manage (`COMMUNITY_HELP.manage`), and once requested the way to their Edit
 * access. The request's note ends on the lighter way, suggest, its middle word the link to it.
 */
export const COMMUNITY_EDIT = {
  edit: "Edit",
  note: (city: string) =>
    `This requests to manage ${city}. You will be able to update its information in real time.`,
  alsoSuggest: ["You can also", "suggest", "a change or correction."],
} as const;

/** A community tile's corner where it lists no place, person or gathering to count. */
export const REACH_OUT = "Reach out";

/** How many communities a vicinity's card holds, at its foot. */
export const VICINITY_PLACES = (n: number) => `${n} ${n === 1 ? "place" : "places"}`;

/** The row of the other communities within a drive of one, at the foot of its page. */
export const ALSO_NEARBY = "Also nearby";

export const YOUR_COMMUNITY = {
  title: "Your community",
  empty: "Choose the community you gather with to keep it at hand.",
  choose: "Choose your community",
  change: "Change",
  /** On a community's own page: the way to make it yours, and the line once it is. */
  set: "Set as your community",
  isYours: "This is your community",
  near: "Nearby",
  /** A card's pill for the reader's own community, after the seal. */
  selected: "Selected",
  search: "City, state or country",
  /** Where the words typed find no community: the place is not listed yet, and the way to add it. */
  notListed: (words: string) =>
    `No community in “${words}” is listed yet. The directory grows as submitters add theirs.`,
  write: "Write to us to add one",
} as const;

/**
 * The foot of the communities on the home page, under the last area: the list is growing and more
 * is coming for communities, then the way to add one. The middle words are the link to write.
 * Then the way to every community (`COMMUNITIES_FULL_LIST`), with its arrow; the app's Explore
 * says both.
 */
export const COMMUNITIES_GROWING = [
  "The list grows as more communities join, and more for gathering together is on the way.",
  "Write to us",
  "to add yours.",
] as const;

/** The link closing the communities' foot on the home page, to the Communities page, its arrow a character of the words. */
export const COMMUNITIES_FULL_LIST = "View the full list →";

/**
 * A community page's last section, above the footnote: asking to manage the listing (or, for
 * someone who keeps it, opening it), and a single suggested change.
 */
export const COMMUNITY_HELP = {
  title: "Help with this listing",
  /** The section on a vicinity's page, over each of its places' requests. */
  titleMany: "Help with these listings",
  /** A community is managed (`PERMISSIONS.manages`), so its own request says so. */
  manage: "Request to manage",
  yours: (city: string) => `You can edit ${city}`,
} as const;
