"use client";

import { RELIGIONS } from "@ws/db";
import { Button, ButtonLink, Chip, ChipGroup, HStack, Text, VStack } from "@ws/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Failure } from "../../../components/failure";
import { WELCOME } from "../../../content/welcome";
import { setReligion } from "../../../lib/auth/actions";
import { welcomeHref } from "../../../lib/auth/next";

/**
 * The religion asked after a sign-in, as the app's step and the profile's dialog ask it: one of
 * the religions, chosen from chips that wrap so the whole question fits a screen, and Continue gives it. Submitter goes on to the community; the rest go on to
 * `next`. Not now leaves it for a later sign-in.
 */
export function ReligionStep({ next }: { next: string }) {
  const router = useRouter();
  const [choice, setChoice] = useState("");
  const [why, setWhy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const commit = () =>
    start(async () => {
      const failed = await setReligion(choice).catch(() => "Not saved.");
      setWhy(failed ? `${failed} Try again.` : null);
      if (!failed) router.replace(choice === "submitter" ? welcomeHref(next, "community") : next);
    });
  return (
    <VStack spacing="lg">
      <VStack spacing="xs">
        <Text as="h2" font="heading">
          {WELCOME.religion}
        </Text>
        <Text>{WELCOME.religionLine}</Text>
      </VStack>
      <ChipGroup label="Religions">
        {RELIGIONS.map((r) => (
          <Chip
            key={r.key}
            selected={choice === r.key}
            aria-pressed={choice === r.key}
            disabled={pending}
            onClick={() => setChoice(r.key)}
          >
            {r.label}
          </Chip>
        ))}
      </ChipGroup>
      {why ? <Failure why={why} /> : null}
      <HStack spacing="sm" wrap>
        <Button variant="primary" disabled={!choice || pending} onClick={commit}>
          Continue
        </Button>
        <ButtonLink href={next}>{WELCOME.later}</ButtonLink>
      </HStack>
    </VStack>
  );
}
