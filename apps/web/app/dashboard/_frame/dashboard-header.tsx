import { site } from "@ws/site";
import { BACKDROP_HOST, Backdrop, cn, Lede, Shell, VStack } from "@ws/ui";
import type { ReactNode } from "react";
import type { DashboardGroupId, TabId } from "../../../lib/dashboard/tools";
import { DashboardTools } from "./dashboard-tools";
import { PublicPage } from "./public-page";

export const sectionIntro: Record<TabId, string> = {
  profile: "Your account details, permissions and daily AI allowance.",
  "member-notifications": "Choose which updates you receive and where they reach you.",
  "member-settings": "Manage your profile, sign-in methods and active sessions.",
  communities: "Find local communities, meeting places and online groups.",
  "app-activity": "See how guests and signed-in readers use the iOS and Android apps.",
  members: "Find registered accounts and review roles and permissions.",
  requests: "Review edit requests and suggestions from readers.",
  library: "Find works, organize shelves and review statements from the Library.",
  quran: "Check translation progress and manage recitations.",
  music: "Manage the music collection and experiment with AI.",
  studio: "Footage, pictures, sound and templates to make things with. Drafts stay off the site.",
  writers: "Review writing assignments and recent activity.",
  notifications: "Check delivery, review announcements and find devices.",
  notices: "Review alerts on the site and in the apps.",
  "whats-new": "Review the changes readers see after an app update.",
  ai: "Review SubmissionAI usage, sources, prompts and limits.",
  data: "Look up a verse and inspect its text, headings and footnotes.",
};
/** The page on the site a section is about, opened from its header. */
export const sectionPublic: Partial<Record<TabId, { label: string; href: string }>> = {
  music: { label: "Open music", href: site.music },
  studio: { label: "Open Studio", href: site.studio },
};
export const groupIntro: Record<DashboardGroupId, string> = {
  people: "Review account activity, communities and requests.",
  content: "Manage the Library, Quran, Music and Studio.",
  operations: "Check service activity, notifications and updates.",
  account: "Your profile, notifications and settings.",
};

export function DashboardHeader({
  heading,
  title,
  actions,
  lede,
  open,
  away = false,
  children,
}: {
  heading: ReactNode;
  title: string;
  actions?: ReactNode;
  lede: string;
  /** The section's page on the site, at the header's foot. */
  open?: { label: string; href: string } | undefined;
  /**
   * A record of the section fills the page and says its own name: the header folds away over it, and
   * back as the section returns, so the page beneath moves rather than jumps.
   */
  away?: boolean;
  children?: ReactNode;
}) {
  return (
    <>
      <div className="dashboard-head" data-away={away || undefined} inert={away}>
        <header className={cn("page-head pt-lg", BACKDROP_HOST)}>
          <Backdrop kind="meridians" place="band" />
          <Shell>
            <VStack spacing="md" alignment="leading">
              <VStack spacing="xs" className="w-full">
                {heading}
                <Lede color="secondary" width="reading">
                  {lede}
                </Lede>
              </VStack>
              {open ? <PublicPage {...open} /> : null}
            </VStack>
          </Shell>
        </header>
      </div>
      {children || actions ? (
        <DashboardTools title={title} actions={actions}>
          {children}
        </DashboardTools>
      ) : null}
    </>
  );
}

export function DashboardBody({
  close = false,
  way,
  children,
}: {
  /** It opens on the way down to a record, whose name follows close beneath it. */
  close?: boolean;
  /** Which way its page was reached, which is the way it comes in. */
  way?: "down" | "up" | undefined;
  children: ReactNode;
}) {
  return (
    <VStack spacing={close ? "xs" : "lg"} className="dashboard-body min-w-0" data-way={way}>
      {children}
    </VStack>
  );
}
