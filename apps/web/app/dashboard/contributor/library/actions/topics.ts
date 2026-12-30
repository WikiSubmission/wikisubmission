"use server";

// The Library's topics on the dashboard: found by name, a work filed under one or taken out, a
// topic added, its entry written and approved, its name, and its removal.

import { isUuid, librarySlug } from "@ws/db";
import { revalidateTag } from "next/cache";
import { authClient, requireViewer } from "../../../../../lib/auth/server";
import { justMade } from "../../../../../lib/dashboard/coded";
import { CACHE_TAG } from "../../../../../lib/quran";
import { topicHref } from "../links";
import { refusal } from "./common";

export async function searchTopics(query: string) {
  await requireViewer("contributor");
  const { data, error } = await (await authClient())
    .from("library_topics")
    .select("id,title")
    .ilike("title", `%${query.slice(0, 100).replace(/[%_]/g, "")}%`)
    .order("title")
    .limit(100);
  if (error) throw error;
  return (data ?? []).map((t) => ({ value: t.id, label: t.title }));
}

/** File a work under a topic, naming a new topic first where none is chosen. */
export async function fileUnderTopic(work: string, topic: string | null, title: string) {
  await requireViewer("contributor");
  if (!isUuid(work)) return { error: "Choose a work." };
  const db = await authClient();
  let id = topic;
  if (!id) {
    const name = title.trim();
    if (!name || name.length > 500) return { error: "Name the topic." };
    const made = await db.rpc("save_library_topic", {
      p_revision: 0,
      p_title: name,
      p_slug: librarySlug(name),
    });
    if (made.error || !made.data) return { error: refusal(made.error) ?? "Not added." };
    id = made.data;
  }
  if (!isUuid(id)) return { error: "Choose a topic." };
  const { error } = await db.rpc("set_library_topic", { p_work: work, p_topic: id, p_link: true });
  const why = refusal(error);
  return why ? { error: why } : { href: topicHref(justMade(id)) };
}

export async function unfileTopic(work: string, topic: string) {
  await requireViewer("contributor");
  if (!isUuid(work) || !isUuid(topic)) return "Choose a topic.";
  const { error } = await (await authClient()).rpc("set_library_topic", {
    p_work: work,
    p_topic: topic,
    p_link: false,
  });
  return refusal(error);
}

export async function addTopic(title: string) {
  await requireViewer("contributor");
  const name = title.trim();
  if (!name || name.length > 500) return { error: "Name the topic." };
  const { data, error } = await (await authClient()).rpc("save_library_topic", {
    p_revision: 0,
    p_title: name,
    p_slug: librarySlug(name),
  });
  const why = refusal(error);
  return why || !data ? { error: why ?? "Not added." } : { href: topicHref(justMade(data)) };
}

/** An admin writes a topic's entry, or rewrites one: it returns to proposed to be read again. */
export async function saveTopicEntry(topic: string, entry: string) {
  await requireViewer("admin");
  if (!isUuid(topic)) return "Choose a topic.";
  if (entry.trim().length < 40) return "An entry says more than that.";
  const { error } = await (await authClient()).rpc("save_ai_topic_entry", {
    p_topic: topic,
    p_entry: entry.trim(),
  });
  if (!error) revalidateTag(CACHE_TAG, { expire: 0 });
  return refusal(error);
}

/** An admin approves a topic's entry for its page, or retires it. */
export async function setTopicEntryState(topic: string, revision: number, state: string) {
  await requireViewer("admin");
  if (!isUuid(topic)) return "Choose a topic.";
  if (!["proposed", "approved", "retired"].includes(state)) return "Choose a state.";
  const { error } = await (await authClient()).rpc("set_ai_topic_entry_state", {
    p_topic: topic,
    p_revision: revision,
    p_state: state,
  });
  if (!error) revalidateTag(CACHE_TAG, { expire: 0 });
  return refusal(error);
}

export async function renameTopic(id: string, revision: number, title: string) {
  await requireViewer("contributor");
  if (!isUuid(id) || !title.trim() || title.length > 500) return "Name the topic.";
  const { error } = await (await authClient()).rpc("save_library_topic", {
    p_id: id,
    p_revision: revision,
    p_title: title.trim(),
    p_slug: librarySlug(title),
  });
  return refusal(error);
}

export async function removeTopic(id: string) {
  await requireViewer("contributor");
  if (!isUuid(id)) return "Choose a topic.";
  const { error } = await (await authClient()).rpc("remove_library_topic", { p_id: id });
  return refusal(error);
}
