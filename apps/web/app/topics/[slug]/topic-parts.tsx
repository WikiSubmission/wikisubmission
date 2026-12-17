"use client";

import { VStack } from "@ws/ui";
import { type ReactNode, useEffect, useRef } from "react";
import { BarSearch } from "../../../components/bar-search";
import { PinnedBar, toHead } from "../../../components/pinned-bar";
import { askTopic } from "../../../lib/search/questions";
import { type TopicTab, TopicTabs } from "./topic-tabs";

const MOST = 10;

/** A topic as the bar's search finds it. */
export interface TopicLink {
  title: string;
  href: string;
}

/**
 * A topic's tabs and the part chosen, the tabs' row pinning beneath the navbar as the page's bar
 * (`PinnedBar`): the way back, the topic's name, the tabs, and every topic found by name. A part
 * chosen from the bar opens at its head, not as far down as the last one was read.
 */
export function TopicParts({
  title,
  back,
  tabs,
  selected,
  topics,
  children,
}: {
  title: string;
  back: string;
  tabs: TopicTab[];
  selected: string;
  topics: TopicLink[];
  children: ReactNode;
}) {
  const part = useRef<HTMLDivElement>(null);
  const last = useRef(selected);
  useEffect(() => {
    if (last.current === selected) return;
    last.current = selected;
    toHead(part.current);
  }, [selected]);

  const suggest = (query: string) => {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    const starts = (t: TopicLink) => Number(t.title.toLowerCase().startsWith(needle));
    return topics
      .filter((t) => t.title.toLowerCase().includes(needle))
      .sort((a, b) => starts(b) - starts(a))
      .slice(0, MOST)
      .map((t) => ({
        id: t.href,
        label: t.title,
        meta: "",
        kind: "document" as const,
        href: t.href,
      }));
  };

  return (
    <PinnedBar
      label={title}
      title={title}
      back={{ href: back, label: "All topics" }}
      controls={<TopicTabs tabs={tabs} selected={selected} />}
      pinned="center"
      search={
        <BarSearch
          label="Search topics"
          suggest={suggest}
          empty="No topic matches."
          ask={askTopic}
        />
      }
      content={part}
    >
      <VStack spacing="lg" width="narrow">
        {children}
      </VStack>
    </PinnedBar>
  );
}
