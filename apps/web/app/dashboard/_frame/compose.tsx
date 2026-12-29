"use client";

import { MAX_ACTION_HREF, MAX_ACTION_LABEL } from "@ws/db/contract";
import { PageSheetRow } from "@ws/reader";
import {
  Button,
  HStack,
  Input,
  Menu,
  Option,
  OptionList,
  Segmented,
  SegmentedItem,
  Text,
  VStack,
} from "@ws/ui";
import { type ReactNode, useRef, useState } from "react";
import { count } from "../../../lib/format";

/**
 * The parts a record written in steps is built of, as an announcement and a notice are: the steps
 * in the bar's second row, fields named above them, lists named as Settings names its groups,
 * settings that open their choices, a link with its button, and how much a field has left.
 */

/** A composer's steps, each with its title. */
export type StepList<S extends string> = ReadonlyArray<{ id: S; title: string }>;

/**
 * The steps in the bar's second row, numbered: the one open is selected, and a step is reached
 * only once those before it are done.
 */
export function StepBar<S extends string>({
  steps,
  step,
  open,
  disabled,
  onGo,
}: {
  steps: StepList<S>;
  step: S;
  open: (s: S) => boolean;
  disabled: boolean;
  onGo: (s: S) => void;
}) {
  return (
    <PageSheetRow>
      <Segmented aria-label="Steps">
        {steps.map((s, i) => (
          <SegmentedItem
            key={s.id}
            as="button"
            selected={step === s.id}
            disabled={disabled || !open(s.id)}
            onClick={() => onGo(s.id)}
          >
            {`${i + 1}. ${s.title}`}
          </SegmentedItem>
        ))}
      </Segmented>
    </PageSheetRow>
  );
}

/** The three steps a composer is written in. */
export const STEPS = [
  { id: "audience", title: "Audience" },
  { id: "message", title: "Message" },
  { id: "review", title: "Review" },
] as const;
export type Step = (typeof STEPS)[number]["id"];

/**
 * Where a composer stands among its steps: the step open, the ones beside it, and whether the
 * audience step shows its table of people in place of its lists (`picking`, which moving to a
 * step closes). `gate` says, from whether the audience and the message are done, which steps may
 * be opened and whether the one open may be left for the next.
 */
export function useSteps() {
  const [step, setStep] = useState<Step>("audience");
  const [picking, setPicking] = useState(false);
  const at = STEPS.findIndex((s) => s.id === step);
  return {
    step,
    setStep,
    picking: step === "audience" && picking,
    setPicking,
    next: STEPS[at + 1]?.id,
    nextTitle: STEPS[at + 1]?.title,
    back: STEPS[at - 1]?.id,
    go: (s: Step) => {
      setPicking(false);
      setStep(s);
    },
    gate: (done1: boolean, done2: boolean) => ({
      open: (s: Step) => s === "audience" || (s === "message" ? done1 : done1 && done2),
      ready: step === "audience" ? done1 : step === "message" ? done2 : done1 && done2,
    }),
  };
}

/**
 * Who a composer's record is for, one list under its name: each group as a whole, then Specific
 * people, which says how many are chosen and opens the table of people.
 */
export function AudienceList<G extends string>({
  label,
  groups,
  to,
  chosen,
  onGroup,
  onPeople,
}: {
  label: string;
  groups: Record<G, { title: string; about: string }>;
  to: G | "people";
  chosen: number;
  onGroup: (group: G) => void;
  onPeople: () => void;
}) {
  return (
    <VStack spacing="xs">
      <ListName>{label}</ListName>
      <OptionList aria-label={label}>
        {(Object.entries(groups) as [G, { title: string; about: string }][]).map(([value, g]) => (
          <Option
            key={value}
            title={g.title}
            subtitle={g.about}
            selected={to === value}
            onClick={() => onGroup(value)}
          />
        ))}
        <Option
          title="Specific people"
          subtitle="Chosen by name from everyone with an account"
          value={chosen ? `${count(chosen)} chosen` : "Choose"}
          opens
          onClick={onPeople}
        />
      </OptionList>
    </VStack>
  );
}

/**
 * Where a composer of any steps stands among them, for one that has no table of people to open:
 * the step open, the ones beside it, and, from which steps are done (`done`, by id), which may be
 * opened (a step once every one before it is done) and whether the one open may be left. It
 * gives `StepBar` and `StepButtons` what `useSteps` gives them.
 */
export function useStepFlow<S extends string>(steps: StepList<S>, done: Record<S, boolean>) {
  const [step, setStep] = useState<S>(steps[0]?.id as S);
  const at = steps.findIndex((s) => s.id === step);
  return {
    step,
    go: setStep,
    next: steps[at + 1]?.id,
    nextTitle: steps[at + 1]?.title,
    back: steps[at - 1]?.id,
    open: (s: S) =>
      steps
        .slice(
          0,
          steps.findIndex((x) => x.id === s),
        )
        .every((x) => done[x.id]),
    ready: done[step],
    picking: false,
    setPicking: () => {},
  };
}

/**
 * The buttons at a composer's foot: Done while the table of people is open; otherwise Back, or
 * `cancel` on the first step, and Next, or on the last step the composer's own button, its
 * children.
 */
export function StepButtons<S extends string>({
  steps,
  ready,
  pending,
  missing,
  cancel,
  children,
}: {
  steps: {
    picking: boolean;
    setPicking: (picking: boolean) => void;
    back: S | undefined;
    next: S | undefined;
    nextTitle: string | undefined;
    go: (step: S) => void;
  };
  ready: boolean;
  pending: boolean;
  /** What the open step still needs, in a sentence, said while its Next is disabled. */
  missing?: string | undefined;
  cancel: ReactNode;
  children: ReactNode;
}) {
  const { picking, setPicking, back, next, go } = steps;
  if (picking)
    return (
      <Button variant="primary" onClick={() => setPicking(false)}>
        Done
      </Button>
    );
  return (
    <>
      {missing && !ready && !pending ? (
        <Text as="span" font="caption" className="me-auto min-w-0">
          {missing}
        </Text>
      ) : null}
      {back ? (
        <Button disabled={pending} onClick={() => go(back)}>
          Back
        </Button>
      ) : (
        cancel
      )}
      {next ? (
        <Button variant="primary" disabled={pending || !ready} onClick={() => go(next)}>
          Next: {steps.nextTitle}
        </Button>
      ) : (
        children
      )}
    </>
  );
}

/** A field with its name above it, so a step reads as a form top to bottom. */
export function Labeled({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <VStack spacing="xs">
      <Text as="label" htmlFor={id} font="label">
        {label}
      </Text>
      {children}
    </VStack>
  );
}

/** A list's name above it, as Settings names its groups. */
export function ListName({ children }: { children: ReactNode }) {
  return (
    <Text as="h3" font="label" color="secondary">
      {children}
    </Text>
  );
}

/**
 * A setting as Settings sets one: its name, what it is set to at the trailing end, and a chevron;
 * a press opens its choices in a menu beneath it, the one chosen checked.
 */
export function SettingRow<V extends string>({
  title,
  value,
  choices,
  onChange,
  disabled,
}: {
  title: string;
  value: V;
  choices: Record<V, string>;
  onChange: (v: V) => void;
  disabled?: boolean;
}) {
  const anchor = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <div ref={anchor}>
        <Option
          title={title}
          value={choices[value]}
          opens
          aria-haspopup="menu"
          aria-expanded={open}
          disabled={disabled}
          onClick={() => setOpen((o) => !o)}
        />
      </div>
      <Menu anchor={anchor} open={open} onClose={() => setOpen(false)} aria-label={title} fit>
        <OptionList>
          {(Object.entries(choices) as [V, string][]).map(([v, label]) => (
            <Option
              key={v || "any"}
              title={label}
              selected={v === value}
              onClick={() => {
                onChange(v);
                setOpen(false);
              }}
            />
          ))}
        </OptionList>
      </Menu>
    </>
  );
}

/** A link and its button's words as a draft holds them, as the previews and the server take them. */
export const actionOf = (href: string, label: string, fallback = "Read more") =>
  href.trim() ? { label: label.trim() || fallback, href: href.trim() } : null;

/** The link a tap or a button opens, and the button's words once there is one. */
export function LinkFields({
  id,
  href,
  label,
  onChange,
  disabled,
  button = "Read more",
}: {
  id: string;
  href: string;
  label: string;
  onChange: (next: { href: string; label: string }) => void;
  disabled: boolean;
  /** The button's words where none are written. */
  button?: string;
}) {
  return (
    <HStack spacing="sm" wrap alignment="top">
      <div className="min-w-0 flex-1">
        <Labeled id={`${id}-href`} label="Link">
          <Input
            id={`${id}-href`}
            value={href}
            maxLength={MAX_ACTION_HREF}
            placeholder="/apps or https://"
            disabled={disabled}
            onChange={(e) => onChange({ href: e.target.value, label })}
          />
        </Labeled>
      </div>
      {href.trim() ? (
        <Labeled id={`${id}-label`} label="Button">
          <Input
            id={`${id}-label`}
            value={label}
            maxLength={MAX_ACTION_LABEL}
            placeholder={button}
            disabled={disabled}
            onChange={(e) => onChange({ href, label: e.target.value })}
          />
        </Labeled>
      ) : null}
    </HStack>
  );
}
