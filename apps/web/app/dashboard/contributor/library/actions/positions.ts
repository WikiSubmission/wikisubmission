"use server";

// SubmissionAI's positions on the Library's dashboard: one written for a work, its statement and
// voice, its state, the topics it is filed under, its evidence, and its removal.

import { isUuid, librarySlug } from "@ws/db";
import { authClient, requireViewer } from "../../../../../lib/auth/server";
import { justMade } from "../../../../../lib/dashboard/coded";
import { positionHref, topicHref } from "../links";
import { refusal } from "./common";

/** A refusal of a position's save in the words a person reads, past the Library's own. */
const positionRefusal = (error: { message: string; code?: string } | null) => {
  if (error?.message.includes("word for word"))
    return "Those words are not in that part as the text has them.";
  if (error?.message.includes("needs a quote")) return "Approval needs a quote the text holds.";
  if (error?.message.includes("no such part")) return "The work has no part with that number.";
  if (error?.message.includes("statement is required")) return "Write the statement.";
  return refusal(error);
};

/** Write a position for a work, which arrives proposed, and say where its sheet is. */
export async function addPosition(work: string, statement: string) {
  await requireViewer("contributor");
  if (!isUuid(work)) return { error: "Choose a work." };
  const words = statement.trim();
  if (!words || words.length > 600)
    return { error: "Write the statement in at most 600 characters." };
  const { data, error } = await (await authClient()).rpc("save_ai_position", {
    p_revision: 0,
    p_data: { work, statement: words },
  });
  const why = positionRefusal(error);
  return why || !data ? { error: why ?? "Not written." } : { href: positionHref(justMade(data)) };
}

/** Change one fact of a position: its statement or its voice. */
export async function savePosition(id: string, revision: number, key: string, value: string) {
  await requireViewer("contributor");
  if (!isUuid(id)) return "Choose a position.";
  if (!["statement", "voice"].includes(key)) return "That cannot be changed here.";
  if (key === "statement" && (!value.trim() || value.length > 600))
    return "Write the statement in at most 600 characters.";
  const { error } = await (await authClient()).rpc("save_ai_position", {
    p_id: id,
    p_revision: revision,
    p_data: { [key]: value.trim() },
  });
  return positionRefusal(error);
}

/** An admin approves a position, retires it, or returns it to proposed. */
export async function setPositionState(id: string, revision: number, state: string) {
  await requireViewer("admin");
  if (!isUuid(id)) return "Choose a position.";
  if (!["proposed", "approved", "retired"].includes(state)) return "Choose a state.";
  const { error } = await (await authClient()).rpc("set_ai_position_state", {
    p_id: id,
    p_revision: revision,
    p_state: state,
  });
  return positionRefusal(error);
}

/** File a position under a topic, naming a new topic first where none is chosen. */
export async function filePositionTopic(position: string, topic: string | null, title: string) {
  await requireViewer("contributor");
  if (!isUuid(position)) return { error: "Choose a position." };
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
  const { error } = await db.rpc("set_ai_position_topic", {
    p_id: position,
    p_topic: id,
    p_on: true,
  });
  const why = refusal(error);
  return why ? { error: why } : { href: topicHref(justMade(id)) };
}

export async function unfilePositionTopic(position: string, topic: string) {
  await requireViewer("contributor");
  if (!isUuid(position) || !isUuid(topic)) return "Choose a topic.";
  const { error } = await (await authClient()).rpc("set_ai_position_topic", {
    p_id: position,
    p_topic: topic,
    p_on: false,
  });
  return refusal(error);
}

/** A quote from one part of the position's work; the save keeps it only if the part holds it. */
export async function addEvidence(position: string, part: number, quote: string, voice: string) {
  await requireViewer("contributor");
  if (!isUuid(position)) return "Choose a position.";
  if (!Number.isInteger(part) || part < 0) return "Give the part's number.";
  const words = quote.trim();
  if (!words || words.length > 1000) return "Give the quote in at most 1000 characters.";
  if (!["khalifa", "quran", "other"].includes(voice)) return "Choose a voice.";
  const { error } = await (await authClient()).rpc("add_ai_evidence", {
    p_position: position,
    p_part: part,
    p_quote: words,
    p_voice: voice,
  });
  return positionRefusal(error);
}

export async function removeEvidence(id: string) {
  await requireViewer("contributor");
  if (!isUuid(id)) return "Choose a quote.";
  const { error } = await (await authClient()).rpc("remove_ai_evidence", { p_id: id });
  return positionRefusal(error);
}

export async function removePosition(id: string) {
  await requireViewer("developer");
  if (!isUuid(id)) return "Choose a position.";
  const { error } = await (await authClient()).rpc("remove_ai_position", { p_id: id });
  return positionRefusal(error);
}
