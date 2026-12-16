import { partLinks } from "@ws/site";
import type { Trail } from "./meta/page-meta";
import { homedGroup } from "./site-groups.ts";

const group = homedGroup("legal");

/**
 * The group's own page, Nonprofit's directory (`/nonprofit`), which the trails open on. The
 * group's documents stand at the site's root, the policies under `/legal`, which redirects here.
 */
export const LEGAL_INDEX = group.home;

/** The group's name as the site map gives it, so a rename reaches the index and every trail. */
export const LEGAL_LABEL = group.label;

/**
 * The group for its directory and its section bar, with the policies the footer lists under Legal
 * on its own: every page that carries the Nonprofit bar is one of these.
 */
export const legalGroup = {
  ...group,
  links: [...group.links, ...partLinks(group.id)],
};

/** A legal page's breadcrumbs: the index, then the page. */
export const legalTrail = (title: string, path: string): Trail => [
  [LEGAL_LABEL, LEGAL_INDEX],
  [title, path],
];
