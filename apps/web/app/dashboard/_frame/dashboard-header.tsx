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
  music: "Browse tracks, artists and genres, and see which recordings are ready to publish.",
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
  children,
}: {
  heading: ReactNode;
  title: string;
  actions?: ReactNode;
  lede: string;
  children?: ReactNode;
}) {
  return (
    <>
      <header className={cn("dashboard-head page-head pt-lg", BACKDROP_HOST)}>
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
