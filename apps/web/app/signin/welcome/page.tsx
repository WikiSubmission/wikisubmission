import { site } from "@ws/site";
import { ButtonLink, Card, HStack, Lede, Shell, Text, VStack } from "@ws/ui";
import { redirect } from "next/navigation";
import { YOUR_COMMUNITY } from "../../../content/communities";
import { WELCOME } from "../../../content/welcome";
import { safeNext, WELCOME_PATH } from "../../../lib/auth/next";
import { authClient, getViewer } from "../../../lib/auth/server";
import { communityViewer } from "../../../lib/communities/viewer";
import { communityChoices } from "../../../lib/dashboard/communities";
import { pageMeta } from "../../../lib/meta/page-meta";
import type { RawQuery } from "../../../lib/reader/params";
import { ChooseCommunity } from "../../dashboard/contributor/communities/physical/choose-community";
import { ReligionStep } from "./religion-step";

export const dynamic = "force-dynamic";

export const metadata = pageMeta({
  kind: "page",
  title: "Welcome",
  description:
    "After signing in to WikiSubmission: your religion and, for a Submitter, the community you gather with.",
  path: WELCOME_PATH,
  index: false,
});

/**
 * What follows a sign-in, as the app's onboarding asks it: for an account that has not given its
 * religion, the question, then for a Submitter their community (`?step=community`). Each can be
 * left for later, and the next sign-in asks again while the religion is not given. An account
 * that has given one goes straight on to `next`, so every sign-in passes through here.
 */
export default async function Welcome({ searchParams }: { searchParams: Promise<RawQuery> }) {
  const raw = await searchParams;
  const one = (k: string) => {
    const v = raw[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const next = safeNext(one("next"));
  const viewer = await getViewer();
  if (!viewer) redirect(`${site.signIn}?next=${encodeURIComponent(next)}`);
  const db = await authClient();
  const { data: profile } = await db
    .from("profiles")
    .select("religion, community_id")
    .eq("id", viewer.id)
    .maybeSingle();
  const community = one("step") === "community";
  // Nothing to ask: the religion given, or a community kept (a choice saved redraws this page).
  if (community ? profile?.religion !== "submitter" || profile.community_id : profile?.religion)
    redirect(next);
  const first = viewer.name.trim().split(/\s+/)[0];
  return (
    <main id="content" className="flex flex-1 items-center py-section-lg">
      <Shell width="reading">
        <VStack width="sheet" className="mx-auto w-full">
          <Card padding="lg">
            {community ? (
              <CommunityStep viewer={viewer.id} next={next} />
            ) : (
              <VStack spacing="lg">
                <Text as="h1" font="title">
                  {WELCOME.greeting(first ?? "")}
                </Text>
                <ReligionStep next={next} />
              </VStack>
            )}
          </Card>
        </VStack>
      </Shell>
    </main>
  );
}

/**
 * A Submitter's community, with the chooser the Communities page draws; a choice saved redraws
 * this page, which then goes on. Not now leaves it.
 */
async function CommunityStep({ viewer, next }: { viewer: string; next: string }) {
  const [choices, who] = await Promise.all([communityChoices(), communityViewer()]);
  return (
    <VStack spacing="lg">
      <VStack spacing="xs">
        <Text as="h1" font="title">
          {YOUR_COMMUNITY.title}
        </Text>
        <Lede>{WELCOME.communityLine}</Lede>
      </VStack>
      <HStack spacing="sm" wrap>
        <ChooseCommunity
          viewer={viewer}
          value=""
          label={YOUR_COMMUNITY.choose}
          choices={choices}
          here={who?.here}
        />
        <ButtonLink href={next}>{WELCOME.later}</ButtonLink>
      </HStack>
    </VStack>
  );
}
