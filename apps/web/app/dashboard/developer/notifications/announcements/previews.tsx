import { emailBrand, emailHtml } from "@ws/db/contract";
import { site } from "@ws/site";
import { designTokens } from "@ws/tokens";
import { Button, Card, CloseGlyph, HStack, MarkdownText, Spacer, Text, VStack } from "@ws/ui";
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
 * A notification on a phone's lock screen, as iOS sets one: the app's mark and name with "now",
 * the title, and the message cut to the four lines a banner holds. The button is the app's, once
 * it is opened.
 */
export function LockScreenPreview({ title, body }: Push) {
  return (
    <Card>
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
    </Card>
  );
}

/**
 * The notification opened in the app: the sheet titled Notification, its title as the heading,
 * the message whole with its links, bold and italic read as the app reads them, and the button
 * that leads, "Read more" where it was given no words.
 */
export function AppSheetPreview({ title, body, action }: Push) {
  return (
    <Card>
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
    </Card>
  );
}

/**
 * The notification in a browser, as a desktop sets one: the title, the message cut short, and its
 * button where the browser shows buttons; a click opens the link.
 */
export function BrowserPreview({ title, body, action }: Push) {
  return (
    <Card>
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
    </Card>
  );
}

/**
 * The notification on an Android phone, as the app draws it: the app's name over the title and
 * the message cut short. The app adds no button; a tap opens the link.
 */
export function AndroidPreview({ title, body }: Push) {
  return (
    <Card>
      <HStack spacing="sm" alignment="top">
        <Mark size={28} />
        <VStack spacing="xs" className="min-w-0 flex-1">
          <HStack spacing="sm">
            <Text as="span" font="caption">
              {site.name}
            </Text>
            <Text as="span" font="caption">
              now
            </Text>
          </HStack>
          <Text as="span" font="label" color="primary" className="line-clamp-1">
            {title || "Title"}
          </Text>
          <Text as="span" font="subhead" className="line-clamp-2">
            {body || "The message"}
          </Text>
        </VStack>
      </HStack>
    </Card>
  );
}

/**
 * Every place a notification is seen: the lock screen, the app once it is opened, an Android
 * phone, a browser.
 */
export function PushPreviews(push: Push) {
  return (
    <VStack spacing="md">
      <Seen where="On a lock screen">
        <LockScreenPreview {...push} />
      </Seen>
      <Seen where="Opened in the iPhone app">
        <AppSheetPreview {...push} />
      </Seen>
      <Seen where="On an Android phone">
        <AndroidPreview {...push} />
      </Seen>
      <Seen where="In a browser">
        <BrowserPreview {...push} />
      </Seen>
    </VStack>
  );
}

/** The email in an inbox's list: who it is from, its subject, and the start of the letter. */
export function InboxPreview({ subject, body }: Letter) {
  return (
    <Card>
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
    </Card>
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
