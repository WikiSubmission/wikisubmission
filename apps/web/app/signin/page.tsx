import { COMMUNITY_ID } from "@ws/db";
import { isLive, site, siteGroups } from "@ws/site";
import { Card, Lede, Shell, Text, TextLink, VStack } from "@ws/ui";
import { redirect } from "next/navigation";
import { Mark } from "../../components/mark";
import { SIGN_IN_FOR } from "../../content/access";
import { isSignInReason, safeNext } from "../../lib/auth/next";
import { getViewer } from "../../lib/auth/server";
import { publishedCommunity } from "../../lib/communities";
import { cityOf } from "../../lib/communities/labels";
import { pageMeta } from "../../lib/meta/page-meta";
import type { RawQuery } from "../../lib/reader/params";
import { SignInButtons } from "./sign-in-buttons";

export const metadata = pageMeta({
  kind: "page",
  title: "Sign in",
  description: `Sign in to ${site.name} with ${site.signInWays} to keep your bookmarks, history, and favorite tracks with your account.`,
  path: site.signIn,
  index: false,
});

/**
 * What a sign-in is about, from where it returns to: a community by its name as its page says it,
 * or "this page" where the address names nothing the page can read.
 */
async function subjectOf(next: string): Promise<string> {
  const id = /^\/communities\/([^/?#]+)/.exec(next)?.[1];
  const c = id && COMMUNITY_ID.test(id) ? await publishedCommunity(id).catch(() => null) : null;
  return c ? cityOf(c) : "this page";
}

/**
 * Sign-in: the mark, then why the person is here where a link said (`for`), naming what it is
 * about from where they return to, or that they come back to where they were; then the ways in.
 */
export default async function SignIn({ searchParams }: { searchParams: Promise<RawQuery> }) {
  const raw = await searchParams;
  const one = (k: string) => {
    const v = raw[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const next = safeNext(one("next"));
  const error = one("error")?.slice(0, 200);
  if (await getViewer()) redirect(next);
  const reason = one("for");
  const lede = isSignInReason(reason)
    ? SIGN_IN_FOR[reason](await subjectOf(next))
    : one("next")
      ? `Continue with ${site.signInWays}, then back to where you were.`
      : `Continue with ${site.signInWays}.`;
  // The policies as the site map lists and names them: a link once the page exists, its name
  // until then.
  const policy = (href: string) => {
    const link = siteGroups.flatMap((g) => g.links).find((l) => l.href === href);
    if (!link) return null;
    return isLive(link) ? <TextLink href={href}>{link.label}</TextLink> : link.label;
  };
  return (
    <main id="content" className="flex flex-1 items-center py-section-lg">
      <Shell width="reading">
        <VStack width="sheet" className="mx-auto w-full">
          <Card padding="lg">
            <VStack spacing="lg">
              <VStack spacing="md">
                <Mark size={48} priority />
                <VStack>
                  <Text as="h1" font="title">
                    Sign in
                  </Text>
                  <Lede>{lede}</Lede>
                </VStack>
              </VStack>
              <SignInButtons next={next} initialError={error ?? null} />
              <Text font="caption" color="secondary">
                By continuing, you agree to the {policy(site.terms)} and {policy(site.privacy)}.
              </Text>
            </VStack>
          </Card>
        </VStack>
      </Shell>
    </main>
  );
}
