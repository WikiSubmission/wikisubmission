import { Card, Lede, Shell, Text, TextLink, VStack } from "@ws/ui";
import { Mark } from "../../../components/mark";
import { pageMeta } from "../../../lib/meta/page-meta";
import type { RawQuery } from "../../../lib/reader/params";
import { emailChoices } from "./actions";
import { EmailChoices } from "./email-choices";

export const metadata = pageMeta({
  kind: "page",
  title: "Your emails",
  description: "Choose which emails WikiSubmission sends you, from the link at an email's foot.",
  path: "/email/preferences",
  index: false,
});

/** Where a signed-in member chooses the same emails, in the dashboard. */
const NOTIFICATIONS = "/dashboard/member/notifications";

/**
 * Where the link at an email's foot lands: every kind of email as a switch, with no sign-in, since
 * the token names the member. Opening it changes nothing, since a mail scanner opens links; a
 * switch does. A mail client's own unsubscribe still stops the one kind (`/email/unsubscribe/one-click`).
 */
export default async function EmailPreferences({
  searchParams,
}: {
  searchParams: Promise<RawQuery>;
}) {
  const raw = (await searchParams).token;
  const token = (Array.isArray(raw) ? raw[0] : raw) ?? "";
  const read = await emailChoices(token);
  const chosen = typeof read === "string" ? null : read;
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
                    Your emails
                  </Text>
                  <Lede>
                    {chosen ? (
                      "Choose what comes by email. Account emails still come when they must."
                    ) : read === "failed" ? (
                      "Your emails could not be read. Try again later."
                    ) : (
                      <>
                        This link no longer works. Choose your emails in{" "}
                        <TextLink href={NOTIFICATIONS}>your notifications</TextLink>.
                      </>
                    )}
                  </Lede>
                </VStack>
              </VStack>
              {chosen ? <EmailChoices token={token} chosen={chosen} /> : null}
            </VStack>
          </Card>
        </VStack>
      </Shell>
    </main>
  );
}
