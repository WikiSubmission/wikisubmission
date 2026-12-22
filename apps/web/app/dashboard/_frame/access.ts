import "server-only";

import { notFound } from "next/navigation";
import { requireViewer } from "../../../lib/auth/server";
import {
  OVERVIEW,
  opens,
  type TabId,
  type ToolId,
  tabById,
  toolById,
} from "../../../lib/dashboard/tools";
import { pageMeta } from "../../../lib/meta/page-meta";

/**
 * A tool's gate, read from its registry entry: a stranger goes to sign in and returns to the page
 * asked for (`requireViewer`'s default, unless `next` names one); someone it does not open
 * (`opens`: below its role and holding no grant of its concern) sees the page as not found. The
 * tile and the tab read the same entry, so a tool is never shown to someone its page would turn
 * away. A server action asks the same gate as its page.
 */
export async function requireTool(id: ToolId, next?: string) {
  const tool = toolById(id);
  const viewer = await requireViewer("member", next);
  if (!opens(viewer, tool)) notFound();
  return { tool, viewer };
}

/** A tab's gate, as a tool's. */
export async function requireTab(id: TabId) {
  const tab = tabById(id);
  const viewer = await requireViewer("member");
  if (!opens(viewer, tab)) notFound();
  return { tab, viewer };
}

const privatePage = (title: string, description: string, path: string) =>
  pageMeta({ kind: "page", title, description, path, index: false });

/**
 * A tool's metadata, from its registry entry. Private, as every dashboard page is. The browser's
 * tab names the section too, since "Activity" alone says little among other tabs.
 */
export const toolMeta = (id: ToolId) => {
  const tool = toolById(id);
  const section = tabById(tool.tab).title;
  return privatePage(
    tool.title === section ? section : `${tool.title}, ${section}`,
    tool.description,
    tool.href,
  );
};

/** A tab's metadata. */
export const tabMeta = (id: TabId, description: string) => {
  const tab = tabById(id);
  return privatePage(tab.title, description, tab.href);
};

/** The Overview's metadata, the dashboard's front. */
export const overviewMeta = privatePage(OVERVIEW.title, OVERVIEW.description, OVERVIEW.href);
