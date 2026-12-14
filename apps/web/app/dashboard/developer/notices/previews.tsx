"use client";

import type { NoticePriority } from "@ws/db/contract";
import { NoticeCard, NoticeStrip, Text, VStack } from "@ws/ui";
import type { ReactNode } from "react";
import { Group } from "../../_frame/tab-page";
import type { Where } from "./fields";

/** A notice's words and its settings, as the previews draw them. */
export interface NoticeLook {
  title: string;
  body: string;
  priority: NoticePriority;
  action: { label: string; href: string } | null;
  dismissible: boolean;
  where: Where;
}

/** One preview under the name of where it is seen. */
function Seen({ where, children }: { where: string; children: ReactNode }) {
  return (
    <VStack spacing="xs">
      <Text as="span" font="caption">
        {where}
      </Text>
      {children}
    </VStack>
  );
}

/**
 * Every place a notice is seen, by platform: on the site the strip atop every page for a high one,
 * the card at the head of the profile for a normal or high one, and the list under Notices for a
 * low one or one closed; in the apps the card at the head of Settings and the list under Notices.
 * The app's card is the site's, and reads the same Markdown.
 */
export function NoticePreviews({ title, body, priority, action, dismissible, where }: NoticeLook) {
  const words = { title: title || "Title", body: body || "The message", action };
  // The close button's handler: drawn here in the browser, since a server page cannot hand a
  // function to the card, which had failed the notice's page for any notice readers may close.
  const close = dismissible ? () => {} : undefined;
  const card = priority !== "low";
  const listed = <NoticeCard title={words.title} body={words.body} action={action} when="now" />;
  const site = where === "all" || where === "web";
  const app = where !== "web";
  return (
    <VStack spacing="lg">
      {site ? (
        <Group id="preview-site" title="On the site">
          <VStack spacing="md">
            {priority === "high" ? (
              <Seen where="Atop every page">
                <div className="overflow-hidden rounded-card">
                  <NoticeStrip id="preview" body={words.body} action={action} onDismiss={close} />
                </div>
              </Seen>
            ) : null}
            {card ? (
              <Seen where="At the head of the profile">
                <NoticeCard
                  title={words.title}
                  body={words.body}
                  action={action}
                  when="now"
                  onDismiss={close}
                />
              </Seen>
            ) : null}
            {card && !dismissible ? null : (
              <Seen
                where={
                  card
                    ? "Under Notices on the profile, once closed"
                    : "Under Notices on the profile"
                }
              >
                {listed}
              </Seen>
            )}
          </VStack>
        </Group>
      ) : null}
      {app ? (
        <Group id="preview-app" title="In the apps">
          <VStack spacing="md">
            {card ? (
              <Seen where="At the head of Settings">
                <NoticeCard
                  title={words.title}
                  body={words.body}
                  action={action}
                  when="now"
                  onDismiss={close}
                />
              </Seen>
            ) : null}
            <Seen where="Under Notices in Settings">{listed}</Seen>
          </VStack>
        </Group>
      ) : null}
    </VStack>
  );
}
