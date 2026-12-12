"use client";

import {
  APP_VERSION,
  AUDIENCE_PLATFORMS,
  AUDIENCE_REGIONS,
  type Audience,
  type AudiencePlatform,
  type AudienceRegion,
  describeVersions,
  MAX_ANNOUNCEMENT_BODY,
  MAX_ANNOUNCEMENT_TITLE,
  MAX_EMAIL_BODY,
  MAX_EMAIL_SUBJECT,
  MAX_EMAIL_TITLE,
} from "@ws/db/contract";
import { PageSheetBack, PageSheetFooter } from "@ws/reader";
import {
  Button,
  ButtonLink,
  Fact,
  Facts,
  FieldDialog,
  HStack,
  Input,
  Option,
  OptionList,
  PlusGlyph,
  Text,
  TextArea,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { NO_INBOX } from "../../../../../content/announcements";
import { count } from "../../../../../lib/format";
import { sessionStore } from "../../../../../lib/storage";
import {
  AudienceList,
  actionOf,
  Labeled,
  LinkFields,
  ListName,
  SettingRow,
  STEPS,
  type Step,
  StepBar,
  StepButtons,
  useSteps,
} from "../../../_frame/compose";
import { PeopleTable } from "../../../_frame/people-table";
import { Group } from "../../../_frame/tab-page";
import {
  type AnnouncementPerson,
  announcementIosVersions,
  announcementPeople,
  announcementReach,
  publishAnnouncement,
} from "../actions";
import { EmailPreviews, PushPreviews } from "./previews";

/**
 * Who an announcement goes to, one choice: a group as a whole (everyone, by whether they are
 * signed in, or by the least role they hold), or people chosen by name.
 */
const GROUPS = {
  everyone: {
    title: "Everyone",
    about: "Every device that takes announcements, and every member's inbox",
    audience: {},
  },
  members: { title: "Members", about: "Everyone signed in", audience: { who: "members" } },
  guests: {
    title: "Guests",
    about: "Devices signed out, which have no inbox",
    audience: { who: "guests" },
  },
  contributors: {
    title: "Contributors and above",
    about: "The people who help run the site",
    audience: { who: "members", role: "contributor" },
  },
  developers: {
    title: "Developers and above",
    about: "Developers, admins and the board",
    audience: { who: "members", role: "developer" },
  },
  admins: {
    title: "Admins and the board",
    about: "Those who run the nonprofit",
    audience: { who: "members", role: "admin" },
  },
} as const satisfies Record<string, { title: string; about: string; audience: Audience }>;
type To = keyof typeof GROUPS | "people";

/** A notification as it is written: its words, and where a tap leads. */
interface PushDraft {
  title: string;
  body: string;
  href: string;
  label: string;
}
/** An email as it is written: its subject, a heading inside it, its letter, and its button. */
interface EmailDraft {
  subject: string;
  heading: string;
  body: string;
  href: string;
  label: string;
}
const NEW_PUSH: PushDraft = { title: "", body: "", href: "", label: "" };

const DEVICES: Record<"" | AudiencePlatform, string> = {
  "": "Every device",
  ...AUDIENCE_PLATFORMS,
};
const REGIONS: Record<"" | AudienceRegion, string> = { "": "Anywhere", ...AUDIENCE_REGIONS };

/**
 * An announcement half written, as the tab keeps it across a reload: every choice made so far and
 * `request`, the id its publish carries, so a publish sent again after a reload is the same one.
 */
interface Draft {
  request: string;
  step: Step;
  to: To;
  chosen: AnnouncementPerson[];
  where: "" | AudienceRegion;
  devices: "" | AudiencePlatform;
  /** The iPhone app's versions, from and up to, as typed. */
  min: string;
  max: string;
  push: PushDraft | null;
  mail: EmailDraft | null;
}

/** Where the tab keeps a viewer's draft: one a viewer, so the next to sign in here starts clean. */
const draftKey = (viewer: string) => `ws.announcement-draft:${viewer}`;

/** The draft the tab kept, or null: none, private browsing, or one an older build wrote. */
function keptDraft(viewer: string): Draft | null {
  return sessionStore.readJson(draftKey(viewer), (data) => {
    const d = data as Draft | null;
    const whole =
      d &&
      typeof d.request === "string" &&
      STEPS.some((s) => s.id === d.step) &&
      (d.to === "people" || d.to in GROUPS) &&
      Array.isArray(d.chosen) &&
      d.where in REGIONS &&
      d.devices in DEVICES &&
      typeof d.min === "string" &&
      typeof d.max === "string";
    return whole ? d : null;
  });
}

function forgetDraft(viewer: string) {
  // Nothing was kept where storage is closed.
  sessionStore.remove(draftKey(viewer));
}

/** How many of the versions in use the audience step names; the oldest are left out. */
const VERSIONS_NAMED = 4;

/** How long typing rests before a read goes to the server. */
const SETTLE_MS = 250;

/** Whether a channel holds anything written, so removing it would lose words. */
const written = (draft: PushDraft | EmailDraft) => Object.values(draft).some((v) => v.trim());

/** What an announcement can reach of a person, in a few words. */
function reachOf(p: AnnouncementPerson) {
  if (p.muted) return "Announcements off";
  const parts = [
    p.ios ? `${p.ios} ${p.ios === 1 ? "iPhone" : "iPhones"}` : null,
    p.android ? `${p.android} Android` : null,
    p.web ? `${p.web} ${p.web === 1 ? "browser" : "browsers"}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : "No device";
}

/**
 * A new announcement, for an admin, in the sheet over the list, in three steps the bar's second
 * row names and moves between, each one already done open to go back to: Audience, Message,
 * Review. Audience is everything that decides who it reaches: Send to, a group as a whole or
 * Specific people, which opens the table of people as a page within the sheet; then Narrow it, a
 * group's region and the devices a push goes to, and for the iPhone app its versions, written
 * against the versions its devices run now ("before 4.6" is up to 4.5). Message begins with how
 * it goes out: it is built of its channels, a push notification, an email, or both, each added,
 * written for itself and removed on its own; the email starts as a copy of the notification. An
 * email cannot go to guests or with versions, since an inbox has neither an account nor a
 * version; the composer says so and keeps what was written. A channel with words in it asks
 * before it is removed. Versions are judged when Next is pressed, and the foot says why the step
 * holds, so nothing swaps as they are typed. Review says where each goes and how
 * far it reaches, with every place it is seen: the lock screen, the app once opened, a browser;
 * the inbox and the email opened. The foot holds Back and Next, and Publish on the last step,
 * which asks first, saying how far it reaches: an announcement cannot be unsent. A publish carries
 * an id made as the composer opens, so one sent twice (a second press, a retry after an answer
 * that was lost) is published once. The draft is kept in the tab across a reload, for this
 * viewer, until it is published or cancelled.
 */
export function Composer({ done, viewer }: { done: string; viewer: string }) {
  const router = useRouter();
  const id = useId();
  const steps = useSteps();
  const { step, setStep, picking, setPicking } = steps;
  const [to, setTo] = useState<To>("everyone");
  const [chosen, setChosen] = useState<Map<string, AnnouncementPerson>>(new Map());
  const [where, setWhere] = useState<"" | AudienceRegion>("");
  const [devices, setDevices] = useState<"" | AudiencePlatform>("");
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  const [inUse, setInUse] = useState<{ version: string; devices: number }[]>([]);
  const [push, setPush] = useState<PushDraft | null>(null);
  const [mail, setMail] = useState<EmailDraft | null>(null);
  const [reach, setReach] = useState<{ devices: number; emails: number } | null>(null);
  const [request, setRequest] = useState("");
  const [asking, setAsking] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  // A channel whose removal waits on the question, and whether Next found the versions wrong.
  const [dropping, setDropping] = useState<"push" | "mail" | null>(null);
  const [judged, setJudged] = useState(false);
  const [pending, start] = useTransition();
  // The kept draft is read after the first paint, since the server has none to render; nothing
  // is written back before that, so an empty composer never replaces it.
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    const kept = keptDraft(viewer);
    if (kept) {
      setStep(kept.step);
      setTo(kept.to);
      setChosen(new Map(kept.chosen.map((p) => [p.id, p])));
      setWhere(kept.where);
      setDevices(kept.devices);
      setMin(kept.min);
      setMax(kept.max);
      setPush(kept.push);
      setMail(kept.mail);
    }
    setRequest(kept?.request ?? crypto.randomUUID());
    setRestored(true);
  }, [viewer, setStep]);
  useEffect(() => {
    if (!restored) return;
    const draft: Draft = {
      request,
      step,
      to,
      chosen: [...chosen.values()],
      where,
      devices,
      min,
      max,
      push,
      mail,
    };
    // Storage closed or full: the draft lasts as long as the page.
    sessionStore.writeJson(draftKey(viewer), draft);
  }, [restored, viewer, request, step, to, chosen, where, devices, min, max, push, mail]);
  useEffect(() => {
    announcementIosVersions()
      .then(setInUse)
      .catch(() => setInUse([]));
  }, []);

  const people = to === "people";
  const guests = to === "guests";
  // Versions narrow the iPhone app alone, so they count only while the push goes to it.
  const iphone = devices === "ios";
  const versionsOk = !iphone || [min, max].every((v) => !v.trim() || APP_VERSION.test(v.trim()));
  const versions =
    iphone && (min.trim() || max.trim()) ? { min: min.trim(), max: max.trim() } : null;
  const narrowed = {
    ...(devices ? { platforms: [devices] } : {}),
    ...(versions && versionsOk ? { versions } : {}),
  };
  const audience: Audience = people
    ? { people: [...chosen.keys()], who: "members", ...narrowed }
    : { ...GROUPS[to].audience, ...narrowed, ...(where ? { regions: [where] } : {}) };
  const noInbox = guests ? NO_INBOX.guests : versions ? NO_INBOX.versions : null;
  const key = JSON.stringify(audience);
  useEffect(() => {
    const at = setTimeout(() => {
      announcementReach(JSON.parse(key))
        .then(setReach)
        .catch(() => setReach(null));
    }, SETTLE_MS);
    return () => clearTimeout(at);
  }, [key]);
  const pushed = push
    ? { title: push.title.trim(), body: push.body.trim(), action: actionOf(push.href, push.label) }
    : null;
  const mailed = mail
    ? {
        subject: mail.subject.trim(),
        heading: mail.heading.trim(),
        body: mail.body.trim(),
        action: actionOf(mail.href, mail.label),
      }
    : null;
  // Versions are judged on leaving the step, not as they are typed (`go`).
  const done1 = !people || chosen.size > 0;
  const done2 =
    Boolean(pushed || mailed) &&
    !(mailed && noInbox) &&
    (!pushed || Boolean(pushed.title && pushed.body)) &&
    (!mailed || Boolean(mailed.subject && mailed.body));
  const { open, ready } = steps.gate(done1, done2);
  const flow = {
    ...steps,
    go: (s: Step) => {
      if (step === "audience" && s !== "audience" && !versionsOk) {
        setJudged(true);
        return;
      }
      setJudged(false);
      steps.go(s);
    },
  };
  const removeChannel = (channel: "push" | "mail") => {
    if (channel === "push") setPush(null);
    else setMail(null);
    setDropping(null);
  };
  const askRemove = (channel: "push" | "mail") => {
    const draft = channel === "push" ? push : mail;
    if (draft && written(draft)) setDropping(channel);
    else removeChannel(channel);
  };
  const versionWords = describeVersions(versions);
  const named = inUse.slice(0, VERSIONS_NAMED).map((v) => `${v.version} on ${count(v.devices)}`);
  const running = named.length
    ? ` iPhones run ${named.join(", ")}${inUse.length > VERSIONS_NAMED ? " and older" : ""}.`
    : "";
  const toWords = people
    ? `${count(chosen.size)} ${chosen.size === 1 ? "person" : "people"} by name`
    : GROUPS[to].title;
  const devicesWord = reach
    ? `${count(reach.devices)} ${reach.devices === 1 ? "device" : "devices"}`
    : null;
  const inboxesWord = reach
    ? `${count(reach.emails)} ${reach.emails === 1 ? "inbox" : "inboxes"}`
    : null;
  const reached = [pushed ? devicesWord : null, mailed ? inboxesWord : null]
    .filter(Boolean)
    .join(", ");
  const addEmail = () =>
    setMail({
      subject: push?.title ?? "",
      heading: "",
      body: push?.body ?? "",
      href: push?.href ?? "",
      label: push?.label ?? "",
    });

  const adders = (
    <OptionList aria-label="Add a channel">
      {push ? null : (
        <Option
          leading={<PlusGlyph aria-hidden />}
          title="Push notification"
          subtitle="To the apps and browsers that take announcements"
          disabled={pending}
          onClick={() => setPush(NEW_PUSH)}
        />
      )}
      {mail ? null : (
        <Option
          leading={<PlusGlyph aria-hidden />}
          title="Email"
          subtitle={
            noInbox ??
            (push
              ? "To members' inboxes with the Announcements email on, starting from the notification"
              : "To members' inboxes with the Announcements email on")
          }
          disabled={pending || Boolean(noInbox)}
          onClick={addEmail}
        />
      )}
    </OptionList>
  );

  return (
    <VStack spacing="lg">
      <StepBar steps={STEPS} step={step} open={open} disabled={pending} onGo={flow.go} />

      {picking ? (
        <>
          <PageSheetBack label="Audience" onBack={() => setPicking(false)} />
          <PeopleTable
            chosen={chosen}
            setChosen={setChosen}
            disabled={pending}
            read={announcementPeople}
            columns={[
              { key: "devices", header: "Notifications" },
              { key: "inbox", header: "Email", wide: true },
            ]}
            cells={(p) => ({
              devices: reachOf(p),
              inbox: p.emailed ? "On" : p.email ? "Off" : "None",
            })}
          />
        </>
      ) : step === "audience" ? (
        <VStack spacing="lg">
          <AudienceList
            label="Send to"
            groups={GROUPS}
            to={to}
            chosen={chosen.size}
            onGroup={setTo}
            onPeople={() => {
              setTo("people");
              setPicking(true);
            }}
          />
          <VStack spacing="xs">
            <ListName>Narrow it</ListName>
            <OptionList aria-label="Narrow it">
              {people ? null : (
                <SettingRow title="Where" value={where} choices={REGIONS} onChange={setWhere} />
              )}
              <SettingRow title="Devices" value={devices} choices={DEVICES} onChange={setDevices} />
            </OptionList>
          </VStack>
          {iphone ? (
            <VStack spacing="xs">
              <HStack spacing="sm" wrap alignment="top">
                <div className="min-w-0 flex-1">
                  <Labeled id={`${id}-min`} label="App from, optional">
                    <Input
                      id={`${id}-min`}
                      value={min}
                      maxLength={20}
                      placeholder={inUse.at(-1)?.version ?? "4.0"}
                      disabled={pending}
                      onChange={(e) => setMin(e.target.value)}
                    />
                  </Labeled>
                </div>
                <div className="min-w-0 flex-1">
                  <Labeled id={`${id}-max`} label="App up to, optional">
                    <Input
                      id={`${id}-max`}
                      value={max}
                      maxLength={20}
                      placeholder={inUse[0]?.version ?? "4.5"}
                      disabled={pending}
                      onChange={(e) => setMax(e.target.value)}
                    />
                  </Labeled>
                </div>
              </HStack>
              <Text font="caption">
                {`Up to 4.5 takes 4.5.3, so before 4.6 is up to 4.5.${running}`}
              </Text>
            </VStack>
          ) : null}
        </VStack>
      ) : step === "message" ? (
        <VStack spacing="lg">
          {push ? (
            <Group
              id={`${id}-push`}
              title="Push notification"
              action={
                <Button
                  size="small"
                  destructive
                  disabled={pending}
                  onClick={() => askRemove("push")}
                >
                  Remove
                </Button>
              }
            >
              <VStack spacing="md">
                <Labeled id={`${id}-push-title`} label="Title">
                  <Input
                    id={`${id}-push-title`}
                    value={push.title}
                    maxLength={MAX_ANNOUNCEMENT_TITLE}
                    disabled={pending}
                    onChange={(e) => setPush({ ...push, title: e.target.value })}
                  />
                </Labeled>
                <Labeled id={`${id}-push-body`} label="Message">
                  <TextArea
                    id={`${id}-push-body`}
                    rows={4}
                    value={push.body}
                    maxLength={MAX_ANNOUNCEMENT_BODY}
                    disabled={pending}
                    onChange={(e) => setPush({ ...push, body: e.target.value })}
                  />
                </Labeled>
                <LinkFields
                  id={`${id}-push`}
                  href={push.href}
                  label={push.label}
                  disabled={pending}
                  onChange={(a) => setPush({ ...push, ...a })}
                />
              </VStack>
            </Group>
          ) : null}

          {mail ? (
            <Group
              id={`${id}-email`}
              title="Email"
              action={
                <Button
                  size="small"
                  destructive
                  disabled={pending}
                  onClick={() => askRemove("mail")}
                >
                  Remove
                </Button>
              }
            >
              <VStack spacing="md">
                <Labeled id={`${id}-email-subject`} label="Subject">
                  <Input
                    id={`${id}-email-subject`}
                    value={mail.subject}
                    maxLength={MAX_EMAIL_SUBJECT}
                    disabled={pending}
                    onChange={(e) => setMail({ ...mail, subject: e.target.value })}
                  />
                </Labeled>
                <Labeled id={`${id}-email-heading`} label="Heading, optional">
                  <Input
                    id={`${id}-email-heading`}
                    value={mail.heading}
                    maxLength={MAX_EMAIL_TITLE}
                    placeholder="Same as the subject"
                    disabled={pending}
                    onChange={(e) => setMail({ ...mail, heading: e.target.value })}
                  />
                </Labeled>
                <Labeled id={`${id}-email-body`} label="Message">
                  <TextArea
                    id={`${id}-email-body`}
                    rows={8}
                    value={mail.body}
                    maxLength={MAX_EMAIL_BODY}
                    placeholder="A blank line starts a new paragraph."
                    disabled={pending}
                    onChange={(e) => setMail({ ...mail, body: e.target.value })}
                  />
                </Labeled>
                <LinkFields
                  id={`${id}-email`}
                  href={mail.href}
                  label={mail.label}
                  disabled={pending}
                  onChange={(a) => setMail({ ...mail, ...a })}
                />
              </VStack>
            </Group>
          ) : null}

          {push && (mail || noInbox) ? null : (
            <VStack spacing="xs">
              {push || mail ? null : <ListName>Send as</ListName>}
              {adders}
            </VStack>
          )}
        </VStack>
      ) : (
        <VStack spacing="lg">
          <Facts label="Where it goes">
            <Fact name="To">{toWords}</Fact>
            {people ? null : <Fact name="Where">{REGIONS[where]}</Fact>}
            {pushed ? (
              <Fact name="Notification">
                {devicesWord ? `${DEVICES[devices]}, ${devicesWord}` : ""}
              </Fact>
            ) : null}
            {pushed && versionWords ? (
              <Fact name="Versions">{`${versionWords[0]?.toUpperCase()}${versionWords.slice(1)}`}</Fact>
            ) : null}
            {mailed ? <Fact name="Email">{inboxesWord ?? ""}</Fact> : null}
            <Fact name="Withdrawing">
              {mailed
                ? "Cancels notifications not yet sent. An email once sent stays sent."
                : "Cancels notifications not yet sent."}
            </Fact>
          </Facts>
          {pushed ? (
            <Group id={`${id}-push-preview`} title="Push notification">
              <PushPreviews {...pushed} />
            </Group>
          ) : null}
          {mailed ? (
            <Group id={`${id}-email-preview`} title="Email">
              <EmailPreviews {...mailed} />
            </Group>
          ) : null}
        </VStack>
      )}

      <PageSheetFooter>
        {/* A line of its own on a phone, where it would wrap into the buttons. */}
        <Text as="span" font="caption" className="me-auto min-w-0 basis-full sm:basis-auto">
          {picking
            ? `${count(chosen.size)} chosen`
            : judged && !versionsOk
              ? "A version is numbers between dots, as 4.5."
              : !done1
                ? "Choose someone to send it to."
                : step === "message" && !pushed && !mailed
                  ? "Add a push notification or an email."
                  : mailed && noInbox
                    ? noInbox
                    : reached
                      ? `Reaches ${reached}`
                      : ""}
        </Text>
        <StepButtons
          steps={flow}
          ready={ready}
          pending={pending}
          cancel={
            <ButtonLink href={done} onClick={() => forgetDraft(viewer)}>
              Cancel
            </ButtonLink>
          }
        >
          <Button
            variant="primary"
            disabled={!ready || pending || !request || !versionsOk}
            onClick={() => {
              setWhy(null);
              setAsking(true);
            }}
          >
            Publish
          </Button>
        </StepButtons>
      </PageSheetFooter>
      <FieldDialog
        open={asking}
        onClose={() => setAsking(false)}
        title="Publish announcement"
        note={reached ? `Reaches ${reached}. It cannot be unsent.` : "It cannot be unsent."}
        saveLabel="Publish"
        busy={pending}
        error={why}
        onSave={() =>
          start(async () => {
            const failed = await publishAnnouncement({
              audience,
              push: pushed,
              email: mailed,
              request,
            }).catch(() => "Not published.");
            setWhy(failed);
            if (failed) return;
            forgetDraft(viewer);
            setAsking(false);
            router.push(done);
            router.refresh();
          })
        }
      />
      <FieldDialog
        open={dropping !== null}
        onClose={() => setDropping(null)}
        title={dropping === "mail" ? "Remove email" : "Remove push notification"}
        note="What is written in it is lost."
        destructive
        saveLabel="Remove"
        onSave={() => dropping && removeChannel(dropping)}
      />
    </VStack>
  );
}
