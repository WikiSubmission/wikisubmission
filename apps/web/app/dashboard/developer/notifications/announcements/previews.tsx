import { emailBrand, emailHtml } from "@ws/db/contract";
import { site } from "@ws/site";
import { designTokens } from "@ws/tokens";
import { Button, CloseGlyph, HStack, MarkdownText, Spacer, Text, VStack } from "@ws/ui";
import type { ReactNode } from "react";
import { Mark } from "../../../../../components/mark";

/**
 * The brand an email is sent in, so a preview is the email the worker sends. Its links are
 * relative, so the preview's logo and links resolve against whatever host shows the dashboard (the
 * worker's are absolute, from WEB_URL); the footer names the canonical address either way.
 */
const BRAND = emailBrand(designTokens, {
  name: site.name,
  url: "",
  logo: site.icon,
  status: site.legal.status,
  home: site.url,
});

type Action = { label: string; href: string } | null;

/** A notification's words: its title, its message, and where a tap leads with its button's words. */
export interface Push {
  title: string;
  body: string;
  action: Action;
}

/** An email's words: its subject, a heading inside it, its letter, and its button. */
export interface Letter {
  subject: string;
  heading: string;
  body: string;
  action: Action;
}

/** One preview under the name of where it is seen. */
function Seen({ where, note, children }: { where: string; note?: string; children: ReactNode }) {
  return (
    <VStack spacing="xs">
      <Text as="span" font="caption">
        {note ? `${where}. ${note}` : where}
      </Text>
      {children}
    </VStack>
  );
}

/**
 * A notification on a phone's lock screen, as iOS sets one: the app's mark and name with "now",
 * the title, and the message cut to the four lines a banner holds. The button is the app's, once
 * it is opened.
 */
export function LockScreenPreview({ title, body }: Push) {
  return (
    <div className="glass-float rounded-card p-md">
      <HStack spacing="sm" alignment="top">
        <Mark size={36} />
        <VStack spacing="xs" className="min-w-0 flex-1">
          <HStack spacing="sm">
            <Text as="span" font="caption" color="secondary">
              {site.name}
            </Text>
            <Spacer />
            <Text as="span" font="caption">
              now
            </Text>
          </HStack>
          <Text as="span" font="label" color="primary" className="line-clamp-1">
            {title || "Title"}
          </Text>
          <Text as="span" font="subhead" className="line-clamp-4 whitespace-pre-line">
            {body || "The message"}
          </Text>
        </VStack>
      </HStack>
    </div>
  );
}

/**
 * The notification opened in the app: the sheet titled Notification, its title as the heading,
 * the message whole with its links, bold and italic read as the app reads them, and the button
 * that leads, "Read more" where it was given no words.
 */
export function AppSheetPreview({ title, body, action }: Push) {
  return (
    <div className="glass-float rounded-card p-md">
      <VStack spacing="sm">
        <HStack spacing="sm">
          <CloseGlyph color="tertiary" aria-hidden />
          <Spacer />
          <Text as="span" font="label" color="primary">
            Notification
          </Text>
          <Spacer />
        </HStack>
        <Text as="span" font="heading" color="primary">
          {title || "Title"}
        </Text>
        <MarkdownText text={body || "The message"} color="secondary" />
        {action ? (
          <Button variant="primary" size="small" className="self-start" tabIndex={-1} aria-hidden>
            {action.label}
          </Button>
        ) : null}
      </VStack>
    </div>
  );
}

/**
 * The notification in a browser, as a desktop sets one: the title, the message cut short, and its
 * button where the browser shows buttons; a click opens the link.
 */
export function BrowserPreview({ title, body, action }: Push) {
  return (
    <div className="glass-float rounded-card p-md">
      <HStack spacing="sm" alignment="top">
        <Mark size={28} />
        <VStack spacing="xs" className="min-w-0 flex-1">
          <Text as="span" font="label" color="primary" className="line-clamp-1">
            {title || "Title"}
          </Text>
          <Text as="span" font="subhead" className="line-clamp-2">
            {body || "The message"}
          </Text>
          {action ? (
            <Button size="small" className="self-start" tabIndex={-1} aria-hidden>
              {action.label}
            </Button>
          ) : null}
        </VStack>
      </HStack>
    </div>
  );
}

/** Every place a notification is seen: the lock screen, the app once it is opened, a browser. */
export function PushPreviews(push: Push) {
  return (
    <VStack spacing="md">
      <Seen where="On a lock screen" note="Four lines, then it is cut.">
        <LockScreenPreview {...push} />
      </Seen>
      <Seen
        where="Opened in the iPhone app"
        note="The whole message, with its links, bold and italic, and the button."
      >
        <AppSheetPreview {...push} />
      </Seen>
      <Seen
        where="In a browser"
        note="The button shows where the browser has buttons; a click opens the link."
      >
        <BrowserPreview {...push} />
      </Seen>
    </VStack>
  );
}

/** The email in an inbox's list: who it is from, its subject, and the start of the letter. */
export function InboxPreview({ subject, body }: Letter) {
  return (
    <div className="glass-float rounded-card p-md">
      <VStack spacing="xs">
        <HStack spacing="sm">
          <Text as="span" font="label" color="primary">
            {site.name}
          </Text>
          <Spacer />
          <Text as="span" font="caption">
            now
          </Text>
        </HStack>
        <Text as="span" font="subhead" color="primary" className="line-clamp-1">
          {subject || "Subject"}
        </Text>
        <Text as="span" font="subhead" className="line-clamp-2">
          {body.replace(/\s+/g, " ").trim() || "The message"}
        </Text>
      </VStack>
    </div>
  );
}

/** The email as it reads, drawn by the worker's own template: its heading, letter and button. */
export function EmailPreview({ subject, heading, body, action }: Letter) {
  return (
    <iframe
      title="The email as it reads"
      sandbox=""
      className="aspect-email w-full rounded-card border border-hairline-1"
      srcDoc={emailHtml(
        {
          subject: subject || "Subject",
          title: heading || null,
          body: body || "The message",
          action,
          manage: `${BRAND.url}/email/preferences`,
        },
        BRAND,
      )}
    />
  );
}

/** Every place an email is seen: the inbox's list, and the email opened. */
export function EmailPreviews(letter: Letter) {
  return (
    <VStack spacing="md">
      <Seen where="In an inbox">
        <InboxPreview {...letter} />
      </Seen>
      <Seen where="Opened">
        <EmailPreview {...letter} />
      </Seen>
    </VStack>
  );
}
