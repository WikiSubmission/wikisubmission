import { groupAnchor } from "../../../../lib/communities/labels.ts";
import type { Coded } from "../../../../lib/dashboard/coded.ts";
import { toolById } from "../../../../lib/dashboard/tools.ts";

/** A community's own page on the public site, which shows it once it is public. */
export const publicHref = (id: string) => `/communities/${encodeURIComponent(id)}`;
/** A group online's listing where readers find it: its row on the Online page. */
export const publicOnlineHref = (id: string) => `/communities/online#${groupAnchor(id)}`;
/** A community's sheet, over Physical. */
export const communityHref = (id: string) =>
  `${toolById("physical").href}/${encodeURIComponent(id)}`;
/** A contact's page, within the community's sheet. */
export const contactHref = (community: string, contact: Coded) =>
  `${communityHref(community)}/contacts/${contact.code}`;
/** Physical's Contacts view: every contact across the communities, by region. */
export const everyContactHref = `${toolById("physical").href}/contacts`;
/** Physical's Locations view: every location across the communities, by region. */
export const everyLocationHref = `${toolById("physical").href}/addresses`;
/** Physical's Vicinities view: every vicinity, with its communities and its picture. */
export const everyVicinityHref = `${toolById("physical").href}/vicinities`;
/** A vicinity's sheet, over Vicinities. */
export const vicinitySheetHref = (id: string) => `${everyVicinityHref}/${encodeURIComponent(id)}`;
/** Physical's views besides Communities, its own address: the base, never a sheet. */
export const physicalViews = [everyContactHref, everyLocationHref, everyVicinityHref] as const;
/** A community's changes, newest first, within its sheet. */
export const changesHref = (community: string) => `${communityHref(community)}/changes`;
/** A community's contacts as a list, within its sheet. */
export const contactsHref = (community: string) => `${communityHref(community)}/contacts`;
/** A community's locations as a list, within its sheet. */
export const locationsHref = (community: string) => `${communityHref(community)}/locations`;
/** A gathering's page, within the community's sheet. */
export const meetupHref = (community: string, meetup: Coded) =>
  `${communityHref(community)}/gatherings/${meetup.code}`;
/** A location's page, within the community's sheet. */
export const locationHref = (community: string, location: Coded) =>
  `${communityHref(community)}/locations/${location.code}`;
/** An online community's sheet, over Online. */
export const onlineHref = (id: string) => `${toolById("online").href}/${encodeURIComponent(id)}`;
/** A contact's page, within a group's sheet. */
export const onlineContactHref = (online: string, contact: Coded) =>
  `${onlineHref(online)}/contacts/${contact.code}`;
