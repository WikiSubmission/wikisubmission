"use client";

import {
  APP_VERSION,
  describeNoticeAudience,
  MAX_NOTICE_BODY,
  MAX_NOTICE_TITLE,
  type NoticePriority,
} from "@ws/db/contract";
import { PageSheetBack, PageSheetFooter } from "@ws/reader";
import {
  Button,
  ButtonLink,
  Fact,
  Facts,
  HStack,
  Input,
  Option,
  OptionList,
  OptionSwitch,
  Text,
  TextArea,
  useToast,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { NOT_SAVED_SHORT } from "../../../../content/errors";
import { count } from "../../../../lib/format";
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
} from "../../_frame/compose";
import { PeopleTable } from "../../_frame/people-table";
import { useUnsaved } from "../../_frame/unsaved";
import { noticePeople, saveNotice } from "./actions";
import {
  APPS,
  type App,
  audienceOf,
  GROUPS,
  instantOf,
  localTime,
  type NoticePerson,
  PRIORITIES,
  type Range,
  type To,
  takesVersions,
  toOf,
  WHERE,
  type Where,
  whereOf,
} from "./fields";
import { NoticePreviews } from "./previews";
import type { NoticeRow } from "./reads";

/** A version of each app, as its fields suggest one. */
const VERSION_EXAMPLES: Record<App, Range> = {
  ios: { min: "4.0", max: "4.1" },
  android: { min: "1.0", max: "1.3" },
};

/**
 * A notice written in three steps, new or rewritten under its own id, for an admin, in the sheet
 * over the list: Audience, Message, Review, each one already done open to go back to. Audience is
 * one list, Show to: a group as a whole, or Specific people, which opens the table of people as a
 * page within the sheet; then where it shows, and for each app its versions. Message is its title,
 * its message in a little Markdown, its link and button, its priority (where it stands) and
 * whether readers may close it. Review says who sees it and where, whether it is shown and when it
 * holds, with every place it is seen on the site and in the apps. The foot holds Back and Next, and
 * on the last step Add notice or Save; a refusal says why in a toast. Versions are judged when
 * Next is pressed, and the foot says why the step holds, so nothing swaps as they are typed.
 */
export function NoticeComposer({ notice, done }: { notice?: NoticeRow; done: string }) {
  const router = useRouter();
  const id = useId();
  const n = notice;
  const steps = useSteps();
  const { step, picking, setPicking } = steps;
  const [to, setTo] = useState<To>(n ? toOf(n.audience) : "everyone");
  const [chosen, setChosen] = useState<Map<string, NoticePerson>>(
    new Map((n?.chosen ?? []).map((p) => [p.id, p])),
  );
  const [where, setWhere] = useState<Where>(n ? whereOf(n.audience) : "all");
  const [versions, setVersions] = useState<Record<App, Range>>(() => ({
    ios: { min: n?.audience.versions?.min ?? "", max: n?.audience.versions?.max ?? "" },
    android: {
      min: n?.audience.android_versions?.min ?? "",
      max: n?.audience.android_versions?.max ?? "",
    },
  }));
  const [title, setTitle] = useState(n?.title ?? "");
  const [body, setBody] = useState(n?.body ?? "");
  const [link, setLink] = useState({ href: n?.action_href ?? "", label: n?.action_label ?? "" });
  const [priority, setPriority] = useState<NoticePriority>(n?.priority ?? "normal");
  const [dismissible, setDismissible] = useState(n?.dismissible ?? true);
  const [shown, setShown] = useState(n?.published ?? true);
  const [starts, setStarts] = useState(n ? localTime(n.starts_at) : "");
  const [ends, setEnds] = useState(localTime(n?.ends_at));
  const { toast, show } = useToast();
  // Whether Next found the versions wrong.
  const [judged, setJudged] = useState(false);
  const [pending, start] = useTransition();

  // All of it against how it opened, since a notice being rewritten has settings to lose too.
  const now = JSON.stringify([
    [to, [...chosen.keys()], where, versions],
    [title, body, link, priority, dismissible, shown, starts, ends],
  ]);
  const [opened] = useState(now);
  useUnsaved(now !== opened);

  const people = to === "people";
  const audience = audienceOf(to, [...chosen.keys()], where, versions);
  const action = actionOf(link.href, link.label);
  // An app's versions are judged only while that app is shown to.
  const apps = (Object.keys(APPS) as App[]).filter((app) => takesVersions(where, app));
  const versionsOk = apps.every((app) =>
    Object.values(versions[app]).every((v) => !v.trim() || APP_VERSION.test(v.trim())),
  );
  // Versions are judged on leaving the step, not as they are typed (`flow.go`).
  const done1 = !people || chosen.size > 0;
  const done2 = Boolean(title.trim() && body.trim());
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
  const later = starts && Date.parse(instantOf(starts)) > Date.now();
  const forWords = describeNoticeAudience(
    audience,
    [...chosen.values()].map((p) => p.name),
  );

  return (
    <VStack spacing="lg">
      {toast}
      <StepBar steps={STEPS} step={step} open={open} disabled={pending} onGo={flow.go} />

      {picking ? (
        <>
          <PageSheetBack label="Audience" onBack={() => setPicking(false)} />
          <PeopleTable
            chosen={chosen}
            setChosen={setChosen}
            disabled={pending}
            read={noticePeople}
          />
        </>
      ) : step === "audience" ? (
        <VStack spacing="lg">
          <AudienceList
            label="Show to"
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
            <ListName>Where</ListName>
            <OptionList aria-label="Where">
              <SettingRow title="Shows on" value={where} choices={WHERE} onChange={setWhere} />
            </OptionList>
          </VStack>
          {apps.length ? (
            <VStack spacing="xs">
              {apps.map((app) => (
                <HStack key={app} spacing="sm" wrap alignment="top">
                  {(["min", "max"] as const).map((end) => {
                    const field = `${id}-${app}-${end}`;
                    const label = `${APPS[app]} ${end === "min" ? "from" : "up to"}, optional`;
                    return (
                      <div key={end} className="min-w-0 flex-1">
                        <Labeled id={field} label={label}>
                          <Input
                            id={field}
                            value={versions[app][end]}
                            maxLength={20}
                            placeholder={VERSION_EXAMPLES[app][end]}
                            disabled={pending}
                            onChange={(e) => {
                              const value = e.target.value;
                              setVersions((v) => ({ ...v, [app]: { ...v[app], [end]: value } }));
                            }}
                          />
                        </Labeled>
                      </div>
                    );
                  })}
                </HStack>
              ))}
              <Text font="caption">Each app numbers its own versions. Up to 4.1 takes 4.1.3.</Text>
            </VStack>
          ) : null}
        </VStack>
      ) : step === "message" ? (
        <VStack spacing="lg">
          <VStack spacing="md">
            <Labeled id={`${id}-title`} label="Title">
              <Input
                id={`${id}-title`}
                value={title}
                maxLength={MAX_NOTICE_TITLE}
                placeholder="Welcome to the new look"
                disabled={pending}
                onChange={(e) => setTitle(e.target.value)}
              />
            </Labeled>
            <Labeled id={`${id}-body`} label="Message">
              <TextArea
                id={`${id}-body`}
                rows={5}
                value={body}
                maxLength={MAX_NOTICE_BODY}
                placeholder="**Bold**, *italic*, [a link](/quran). A blank line starts a paragraph."
                disabled={pending}
                onChange={(e) => setBody(e.target.value)}
              />
            </Labeled>
            <LinkFields
              id={`${id}-link`}
              href={link.href}
              label={link.label}
              disabled={pending}
              onChange={setLink}
            />
          </VStack>
          <VStack spacing="xs">
            <ListName>Priority</ListName>
            <OptionList aria-label="Priority">
              {PRIORITIES.map((p) => (
                <Option
                  key={p.value}
                  title={p.label}
                  subtitle={p.about}
                  selected={priority === p.value}
                  onClick={() => setPriority(p.value)}
                />
              ))}
            </OptionList>
          </VStack>
          <OptionList aria-label="Closing">
            <OptionSwitch
              title="Readers may close it"
              subtitle="Closed, it stays listed under Notices"
              checked={dismissible}
              disabled={pending}
              onChange={setDismissible}
            />
          </OptionList>
        </VStack>
      ) : (
        <VStack spacing="lg">
          <Facts label="Who sees it">
            <Fact name="For">{forWords}</Fact>
            <Fact name="Where">{WHERE[where]}</Fact>
            <Fact name="Priority">
              {PRIORITIES.find((p) => p.value === priority)?.label ?? priority}
            </Fact>
          </Facts>
          <VStack spacing="sm">
            <OptionList aria-label="Showing">
              <OptionSwitch
                title="Shown"
                subtitle={shown ? undefined : "Saved hidden, to show later"}
                checked={shown}
                disabled={pending}
                onChange={setShown}
              />
            </OptionList>
            <HStack spacing="sm" wrap alignment="top">
              <div className="min-w-0 flex-1">
                <Labeled id={`${id}-starts`} label="Starts, optional">
                  <Input
                    id={`${id}-starts`}
                    type="datetime-local"
                    value={starts}
                    disabled={pending}
                    onChange={(e) => setStarts(e.target.value)}
                  />
                </Labeled>
              </div>
              <div className="min-w-0 flex-1">
                <Labeled id={`${id}-ends`} label="Ends, optional">
                  <Input
                    id={`${id}-ends`}
                    type="datetime-local"
                    value={ends}
                    disabled={pending}
                    onChange={(e) => setEnds(e.target.value)}
                  />
                </Labeled>
              </div>
            </HStack>
            <Text font="caption">
              Without a start it starts as it is shown; without an end it holds until it is hidden.
            </Text>
          </VStack>
          <NoticePreviews
            title={title.trim()}
            body={body.trim()}
            priority={priority}
            action={action}
            dismissible={dismissible}
            where={where}
          />
        </VStack>
      )}

      <PageSheetFooter>
        <Text as="span" font="caption" className="me-auto min-w-0">
          {picking
            ? `${count(chosen.size)} chosen`
            : judged && !versionsOk
              ? "A version is numbers between dots, as 4.1."
              : people && !chosen.size
                ? "Choose someone to show it to."
                : step === "review"
                  ? shown
                    ? later
                      ? "Shows when it starts."
                      : "Shows within a minute of saving."
                    : "Saved hidden."
                  : forWords}
        </Text>
        <StepButtons
          steps={flow}
          ready={ready}
          pending={pending}
          cancel={<ButtonLink href={done}>Cancel</ButtonLink>}
        >
          <Button
            variant="primary"
            disabled={!ready || pending || !versionsOk}
            onClick={() =>
              start(async () => {
                const saved = await saveNotice(n?.id ?? null, {
                  audience,
                  title,
                  body,
                  priority,
                  action,
                  dismissible,
                  starts: instantOf(starts),
                  ends: instantOf(ends),
                  shown,
                }).catch(() => ({ error: NOT_SAVED_SHORT }));
                if ("error" in saved) return show(saved.error, "danger");
                router.push(saved.href);
                router.refresh();
              })
            }
          >
            {n ? "Save" : "Add alert"}
          </Button>
        </StepButtons>
      </PageSheetFooter>
    </VStack>
  );
}
