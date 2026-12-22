import { BACKDROP_HOST, Backdrop, cn, Lede, Shell, VStack } from "@ws/ui";
import type { ReactNode } from "react";
import type { DashboardGroupId, TabId } from "../../../lib/dashboard/tools";
import { DashboardTools } from "./dashboard-tools";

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
  music: "Say what a track should be and hear it made, or add a recording.",
  writers: "Review writing assignments and recent activity.",
  notifications: "Check delivery, review announcements and find devices.",
  notices: "Review alerts on the site and in the apps.",
  "whats-new": "Review the changes readers see after an app update.",
  ai: "Review SubmissionAI usage, sources, prompts and limits.",
  data: "Look up a verse and inspect its text, headings and footnotes.",
};
export const groupIntro: Record<DashboardGroupId, string> = {
  people: "Review account activity, communities and requests.",
  content: "Browse the library, Quran translations and music.",
  operations: "Check service activity, notifications and updates.",
  account: "Your profile, notifications and settings.",
};

export function DashboardHeader({
  heading,
  title,
  actions,
  lede,
  away = false,
  children,
}: {
  heading: ReactNode;
  title: string;
  actions?: ReactNode;
  lede: string;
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
            <VStack spacing="xs">
              {heading}
              <Lede color="secondary" width="reading">
                {lede}
              </Lede>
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

export function DashboardBody({ children }: { children: ReactNode }) {
  return (
    <VStack spacing="lg" className="dashboard-body min-w-0">
      {children}
    </VStack>
  );
}
