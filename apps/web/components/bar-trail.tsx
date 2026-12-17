"use client";

import { ChevronGlyph, cn, focusRing, HStack, NavLink, Rail, Text } from "@ws/ui";
import { useLayoutEffect, useRef } from "react";

/** One step of the way down to a page: a name, and its page where it has one of its own. */
export interface TrailStep {
  label: string;
  href?: string;
}

/**
 * The way down to a page as its bar shows it, each step back a link and the page itself last, in
 * the first ink. It takes the bar's room whole: where the way is longer than that it scrolls
 * sideways, resting on the page's own name, so no step is cut short or left out.
 */
export function BarTrail({ steps }: { steps: TrailStep[] }) {
  const box = useRef<HTMLDivElement>(null);
  const at = steps.map((s) => s.label).join("/");
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new way down rests on its own end
  useLayoutEffect(() => {
    const rail = box.current?.firstElementChild;
    if (rail) rail.scrollLeft = rail.scrollWidth;
  }, [at]);
  return (
    <div ref={box} className="min-w-0 flex-1">
      <Rail>
        <HStack as="ol" spacing="xs" className="whitespace-nowrap">
          {steps.map((step, i) => (
            <HStack as="li" key={step.href ?? step.label} spacing="xs" className="shrink-0">
              {i > 0 ? <ChevronGlyph color="tertiary" className="shrink-0" aria-hidden /> : null}
              {i === steps.length - 1 ? (
                <Text as="span" font="label-sm" aria-current="page">
                  {step.label}
                </Text>
              ) : step.href ? (
                <NavLink
                  href={step.href}
                  font="label-sm"
                  color="tertiary"
                  className={cn("rounded-control", focusRing)}
                >
                  {step.label}
                </NavLink>
              ) : (
                <Text as="span" font="label-sm" color="tertiary">
                  {step.label}
                </Text>
              )}
            </HStack>
          ))}
        </HStack>
      </Rail>
    </div>
  );
}
