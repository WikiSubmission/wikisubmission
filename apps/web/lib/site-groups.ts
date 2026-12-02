import { type SiteGroup, siteGroups } from "@ws/site";

/** A site-map group with its own page. */
export type HomedGroup = SiteGroup & { home: string };

/** The site map's group by its id, with its page; a group renamed or without one fails the build. */
export function homedGroup(id: string): HomedGroup {
  const group = siteGroups.find((g) => g.id === id);
  if (!group?.home) throw new Error(`The site map has no "${id}" group with a home`);
  return { ...group, home: group.home };
}
